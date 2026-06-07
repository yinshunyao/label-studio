"""
预标注服务

独立进程运行，在 Django Web 服务器启动时以另外的进程方式启动。
负责管理预标注线程，为每个需要预标注的标注任务启动独立的工作线程。

设计要点：
1. 作为独立进程运行，与 Django Web 后端服务解耦
2. 定期轮询数据库，查找处于"预标注"状态的标注任务
3. 为每个标注任务启动独立的预标注线程
4. 支持优雅关闭和线程管理
5. 异常保护机制：线程启动失败重试 3 次，全部失败后自动将项目切换为"标注中"
"""

import logging
import os
import signal
import sys
import threading
import time
from typing import Dict, Optional

logger = logging.getLogger(__name__)

# 轮询间隔（秒）
POLL_INTERVAL = 5
# 线程启动最大重试次数
MAX_THREAD_RETRIES = 3
# 线程启动重试间隔（秒）
THREAD_RETRY_DELAY = 5
# 线程管理锁
_thread_lock = threading.Lock()
# 正在运行的预标注线程 {project_id: thread}
_running_threads: Dict[int, threading.Thread] = {}
# 线程启动失败计数 {project_id: fail_count}
_thread_fail_counts: Dict[int, int] = {}
# 已放弃的项目（重试耗尽），避免轮询时反复处理 {project_id}
_abandoned_projects: set = set()
# 服务停止标志
_stop_event = threading.Event()


def start_service():
    """
    启动预标注服务主循环。

    该函数会：
    1. 初始化 Django 环境
    2. 进入主循环，定期轮询数据库
    3. 为处于"预标注"状态的项目启动工作线程
    """
    logger.info("[预标注服务] 启动...")

    # 支持重复启动：每次启动前重置停止标志
    _stop_event.clear()

    # 仅主线程可注册信号；线程回退模式下跳过，避免 ValueError
    if threading.current_thread() is threading.main_thread():
        signal.signal(signal.SIGINT, _signal_handler)
        signal.signal(signal.SIGTERM, _signal_handler)
    else:
        logger.info("[预标注服务] 当前为非主线程，跳过 signal 注册")

    _recover_stale_processing_on_service_start()

    while not _stop_event.is_set():
        try:
            _poll_and_process()
        except Exception as e:
            logger.error(f"[预标注服务] 轮询异常: {e}", exc_info=True)

        # 等待一段时间后再次轮询
        _stop_event.wait(timeout=POLL_INTERVAL)

    # 等待所有线程完成
    _wait_for_threads()
    logger.info("[预标注服务] 已停止")


def stop_service():
    """停止预标注服务"""
    logger.info("[预标注服务] 正在停止...")
    _stop_event.set()


def _signal_handler(signum, frame):
    """信号处理函数"""
    logger.info(f"[预标注服务] 收到信号 {signum}，准备停止...")
    stop_service()


def _recover_stale_processing_on_service_start():
    """
    服务进程/线程启动时一次性恢复遗留 processing 子任务。
    不在每个项目 worker 启动时重复执行，避免并发 worker 互相重置状态。
    """
    from projects.models import Project
    from projects.choices import ProjectStatusChoices
    from pre_annotate.worker import recover_stale_processing_tasks

    project_ids = Project.objects.filter(
        project_status=ProjectStatusChoices.PRE_ANNOTATING,
    ).values_list('id', flat=True)
    total = 0
    for project_id in project_ids:
        total += recover_stale_processing_tasks(project_id)
    if total:
        logger.warning(
            "[预标注服务] 启动恢复：共 %s 个遗留 processing 子任务已回退为 pending",
            total,
        )


def _poll_and_process():
    """轮询数据库，查找需要预标注的项目"""
    from projects.models import Project
    from projects.choices import ProjectStatusChoices

    # 查找处于"预标注"状态的项目
    pre_annotating_projects = Project.objects.filter(
        project_status=ProjectStatusChoices.PRE_ANNOTATING,
    ).values_list('id', flat=True)

    for project_id in pre_annotating_projects:
        # 跳过已放弃的项目（重试耗尽，已切换为标注中，等待下一轮状态刷新）
        if project_id in _abandoned_projects:
            continue
        _ensure_thread_for_project(project_id)

    # 清理已完成的线程
    _cleanup_finished_threads()

    # 清理已不在"预标注"状态的项目的放弃记录
    active_ids = set(pre_annotating_projects)
    stale_abandoned = _abandoned_projects - active_ids
    if stale_abandoned:
        _abandoned_projects.difference_update(stale_abandoned)


def _ensure_thread_for_project(project_id: int):
    """确保项目有一个运行中的预标注线程"""
    with _thread_lock:
        # 检查是否已有运行中的线程
        if project_id in _running_threads:
            thread = _running_threads[project_id]
            if thread.is_alive():
                return  # 线程仍在运行
            else:
                # 线程已结束，移除
                del _running_threads[project_id]

        # 启动新线程
        thread = threading.Thread(
            target=_run_pre_annotation_worker,
            args=(project_id,),
            name=f"pre_annotate_project_{project_id}",
            daemon=True,
        )
        _running_threads[project_id] = thread
        thread.start()
        logger.info(f"[预标注服务] 启动预标注线程: 项目 {project_id}")


def _run_pre_annotation_worker(project_id: int):
    """
    预标注工作线程入口（带重试保护）。

    该函数在独立线程中运行，处理指定项目的所有子任务预标注。
    如果执行失败，记录失败次数；当失败次数达到 MAX_THREAD_RETRIES 时，
    自动将项目状态切换为"标注中"，避免挂死在"预标注"状态。
    """
    try:
        from pre_annotate.worker import process_pre_annotation_for_project
        process_pre_annotation_for_project(project_id)

        # 成功完成，清除失败计数
        with _thread_lock:
            _thread_fail_counts.pop(project_id, None)

    except Exception as e:
        logger.error(
            f"[预标注服务] 项目 {project_id} 预标注线程异常: {e}",
            exc_info=True,
        )

        # 累计失败次数
        with _thread_lock:
            _thread_fail_counts[project_id] = _thread_fail_counts.get(project_id, 0) + 1
            fail_count = _thread_fail_counts[project_id]

        if fail_count < MAX_THREAD_RETRIES:
            logger.warning(
                f"[预标注服务] 项目 {project_id} 第 {fail_count}/{MAX_THREAD_RETRIES} 次失败，"
                f"将在下次轮询时重试"
            )
            # 不做任何恢复，等待下次轮询自动重试
        else:
            logger.error(
                f"[预标注服务] 项目 {project_id} 已失败 {fail_count} 次（达到上限），"
                f"将强制切换为标注中状态"
            )
            # 清除失败计数，标记为已放弃
            with _thread_lock:
                _thread_fail_counts.pop(project_id, None)
                _abandoned_projects.add(project_id)

            # 使用自包含的恢复逻辑（不依赖 worker.py），避免恢复也失败
            _force_transition_to_annotating(project_id)


def _force_transition_to_annotating(project_id: int):
    """
    强制将项目从预标注状态切换为标注中状态。

    自包含实现，不依赖 pre_annotate.worker 模块，
    确保即使 worker.py 缺失或损坏，也能正确恢复项目状态。
    """
    try:
        from projects.models import Project
        from projects.choices import ProjectStatusChoices

        project = Project.objects.get(id=project_id)

        # 1. 更新 project_status 字段
        project.project_status = ProjectStatusChoices.ANNOTATING
        project.save(update_fields=['project_status'])

        # 2. 更新 FSM 状态
        try:
            from fsm.state_choices import ProjectStateChoices
            from fsm.state_manager import StateManager, get_fsm_cache
            from fsm.state_models import ProjectState
            from users.models import User

            # 获取或创建系统用户
            system_user, _ = User.objects.get_or_create(
                email='pre_annotate@system.local',
                defaults={
                    'username': '预标注系统',
                    'first_name': '预标注',
                    'last_name': '系统',
                    'is_active': False,
                },
            )

            is_fsm_enabled = StateManager._is_fsm_enabled(user=system_user)

            if not is_fsm_enabled:
                ProjectState.objects.create(
                    project=project,
                    state=ProjectStateChoices.ANNOTATING,
                    previous_state=ProjectStateChoices.PRE_ANNOTATING,
                    transition_name='pre_annotate_failed_recovery',
                    triggered_by=system_user,
                    context_data={'reason': '预标注线程异常，自动恢复'},
                    reason='预标注线程重试耗尽，强制进入标注状态',
                    organization_id=project.organization_id,
                    created_by_id=project.created_by_id,
                )
            else:
                StateManager.transition_state(
                    entity=project,
                    new_state=ProjectStateChoices.ANNOTATING,
                    transition_name='pre_annotate_failed_recovery',
                    user=system_user,
                    organization_id=project.organization_id,
                    reason='预标注线程重试耗尽，强制进入标注状态',
                    force_state_record=True,
                )

            # 清除缓存
            cache_key = StateManager.get_cache_key(project)
            fsm_cache = get_fsm_cache()
            fsm_cache.delete(cache_key)

        except Exception as e:
            logger.error(
                f"[预标注服务] 项目 {project_id} 异常恢复时 FSM 状态转换失败: {e}",
                exc_info=True,
            )

        logger.info(f"[预标注服务] 项目 {project_id} 已强制切换为标注中状态（异常恢复）")

    except Exception as e:
        logger.error(
            f"[预标注服务] 项目 {project_id} 异常恢复失败，项目可能仍挂在预标注状态: {e}",
            exc_info=True,
        )


def _cleanup_finished_threads():
    """清理已完成的线程"""
    with _thread_lock:
        finished = [
            pid for pid, thread in _running_threads.items()
            if not thread.is_alive()
        ]
        for pid in finished:
            del _running_threads[pid]
            logger.debug(f"[预标注服务] 清理已完成线程: 项目 {pid}")


def _wait_for_threads(timeout: float = 30):
    """等待所有线程完成"""
    with _thread_lock:
        threads = list(_running_threads.values())

    for thread in threads:
        thread.join(timeout=timeout)
        if thread.is_alive():
            logger.warning(f"[预标注服务] 线程 {thread.name} 超时未结束")


def get_running_projects() -> list[int]:
    """获取正在运行预标注的项目列表"""
    with _thread_lock:
        return [
            pid for pid, thread in _running_threads.items()
            if thread.is_alive()
        ]


def notify_new_project(project_id: int):
    """
    通知预标注服务有新项目需要处理。

    当项目进入预标注状态时，可以调用此函数立即触发处理，
    而不需要等待下一次轮询。

    若预标注由独立子进程负责（spawn 模式），Web 进程内不得再启动 worker，
    否则与子进程轮询重复，导致同一子任务被调用两次大模型。
    """
    try:
        from pre_annotate.startup import is_subprocess_service_running

        if is_subprocess_service_running():
            logger.info(
                "[预标注服务] notify 项目 %s：独立服务进程已运行，由子进程轮询处理（跳过 Web 内线程）",
                project_id,
            )
            return
    except Exception as exc:
        logger.debug("[预标注服务] notify 子进程检测失败，继续本进程内调度: %s", exc)

    # 新项目通知时，清除之前可能存在的失败记录和放弃标记
    with _thread_lock:
        _thread_fail_counts.pop(project_id, None)
        _abandoned_projects.discard(project_id)
    _ensure_thread_for_project(project_id)
