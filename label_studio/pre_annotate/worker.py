"""
预标注工作线程

负责处理单个标注任务的预标注：
1. 搜索未完成的子任务
2. 分批次调用大模型进行标注
3. 将标注结果写回数据库
4. 支持错误重试

设计要点：
- 每次限定 10 条记录
- 重试次数默认为 3 次
- 重试失败设置子任务状态为"标注中"
- 标注结果以系统用户（预标注）写入数据库
"""

import copy
import json
import random
import logging
import os
import time
import traceback
import threading
from io import BytesIO
from typing import Optional
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import quote, unquote
import hashlib
from contextlib import nullcontext

from pre_annotate.config_utils import normalize_bool

logger = logging.getLogger(__name__)

# 每批处理的子任务数量
BATCH_SIZE = 10
# 默认重试次数
DEFAULT_MAX_RETRIES = 3
# 重试间隔（秒）
RETRY_DELAY = 2
DEFAULT_SMALL_MODEL_TIMEOUT_SEC = 60
PRE_ANNOTATE_IMAGE_MODE = 'preview'
_SMALL_MODEL_PREDICT_URL_HINTS: dict[str, str] = {}
_SQLITE_WRITE_LOCK = threading.Lock()


def _is_sqlite_backend() -> bool:
    try:
        from django.db import connection
        return connection.vendor == 'sqlite'
    except Exception:
        return False


def _sqlite_write_context():
    return _SQLITE_WRITE_LOCK if _is_sqlite_backend() else nullcontext()


def _configure_sqlite_busy_timeout():
    """
    SQLite 写锁等待时间（毫秒），减少瞬时并发写触发 database is locked。
    可通过 PRE_ANNOTATE_SQLITE_BUSY_TIMEOUT_MS 覆盖，默认 15000ms。
    """
    if not _is_sqlite_backend():
        return
    try:
        from django.db import connection
        raw = os.environ.get('PRE_ANNOTATE_SQLITE_BUSY_TIMEOUT_MS', '15000')
        timeout_ms = int(raw)
        timeout_ms = max(1000, min(timeout_ms, 120000))
        with connection.cursor() as cursor:
            cursor.execute(f'PRAGMA busy_timeout = {timeout_ms}')
        logger.info(f"[预标注] SQLite busy_timeout 已设置: {timeout_ms}ms")
    except Exception as exc:
        logger.warning(f"[预标注] 设置 SQLite busy_timeout 失败: {exc}")


def _is_database_locked_error(exc: Exception) -> bool:
    if exc is None:
        return False
    msg = str(exc).lower()
    return 'database is locked' in msg or 'database table is locked' in msg


def _get_small_model_timeout_sec(task_config: Optional[dict] = None) -> float:
    """
    小模型推理超时（秒）优先级：
    1. task_config.preannotation_small_model_timeout_sec
    2. 环境变量 PRE_ANNOTATE_SMALL_MODEL_TIMEOUT_SEC
    3. 默认值 DEFAULT_SMALL_MODEL_TIMEOUT_SEC
    """
    config_value = None
    if isinstance(task_config, dict):
        config_value = task_config.get('preannotation_small_model_timeout_sec')

    if config_value is not None:
        raw = config_value
    else:
        raw = os.getenv('PRE_ANNOTATE_SMALL_MODEL_TIMEOUT_SEC', str(DEFAULT_SMALL_MODEL_TIMEOUT_SEC))

    try:
        value = float(raw)
    except (TypeError, ValueError):
        value = float(DEFAULT_SMALL_MODEL_TIMEOUT_SEC)
    return max(1.0, value)


def process_pre_annotation_for_project(project_id: int):
    """
    处理单个标注任务的所有子任务预标注。

    该函数在预标注线程中被调用，负责：
    1. 获取项目和预标注配置
    2. 分批查询待处理的子任务
    3. 调用大模型进行预标注
    4. 将结果写回数据库
    5. 全部完成后，切换项目状态为"标注中"

    :param project_id: 标注任务（项目）ID
    """
    import django
    django.setup()
    _configure_sqlite_busy_timeout()

    from django.conf import settings
    from projects.models import Project
    from projects.choices import ProjectStatusChoices
    from tasks.models import Task, Annotation
    from tasks.choices import PreAnnotateStatusChoices
    from users.models import User

    try:
        project = Project.objects.get(id=project_id)
    except Project.DoesNotExist:
        logger.error(f"[预标注] 项目 {project_id} 不存在")
        return

    if project.project_status != ProjectStatusChoices.PRE_ANNOTATING:
        logger.info(
            f"[预标注] 项目 {project_id} 当前状态为 {project.project_status}，"
            f"非预标注状态，终止本次线程"
        )
        return

    task_config = project.task_config or {}

    llm_enabled = normalize_bool(task_config.get('preannotation_llm_enabled'), default=True)
    small_model_enabled = normalize_bool(task_config.get('preannotation_small_model_enabled'), default=False)

    if not llm_enabled and not small_model_enabled:
        logger.error(f"[预标注] 项目 {project_id} 未启用任何模型来源")
        transition_project_to_annotating(project)
        return

    # 获取大模型配置
    preannotation_model = task_config.get('preannotation_model', '')
    if llm_enabled and not preannotation_model:
        logger.error(f"[预标注] 项目 {project_id} 启用了大模型但未配置模型名称")
        transition_project_to_annotating(project)
        return

    # 获取小模型配置
    small_model_api_url = (task_config.get('preannotation_small_model_api_url') or '').strip()
    small_model_service = None
    if small_model_enabled:
        try:
            from model_services.models import ModelService
            service_id = task_config.get('preannotation_small_model_service_id')
            if service_id:
                small_model_service = ModelService.objects.filter(
                    id=service_id,
                    organization_id=project.organization_id,
                ).first()
                if small_model_service and (small_model_service.api_url or '').strip():
                    small_model_api_url = (small_model_service.api_url or '').strip()
        except Exception:
            small_model_service = None
    if small_model_enabled and not small_model_service and not small_model_api_url:
        logger.error(f"[预标注] 项目 {project_id} 启用了小模型但未选择服务或 API 地址")
        transition_project_to_annotating(project)
        return

    if small_model_enabled and small_model_service:
        try:
            from model_services.startup import wait_for_model_service_ready

            wait_error = wait_for_model_service_ready(
                int(small_model_service.id),
                project.organization_id,
                kickoff_if_stopped=True,
            )
            if wait_error:
                logger.error(
                    "[预标注] 项目 %s 小模型服务未就绪，终止预标注: %s",
                    project_id,
                    wait_error,
                )
                transition_project_to_annotating(project)
                return
            small_model_service.refresh_from_db()
            small_model_api_url = (small_model_service.api_url or small_model_api_url or '').strip()
            try:
                from projects.label_config_extend import sync_small_model_class_names_into_project

                added_labels = sync_small_model_class_names_into_project(project, small_model_service)
                if added_labels:
                    logger.info(
                        "[预标注] 项目 %s 已按小模型 class_name 扩展任务标签: +%d",
                        project_id,
                        len(added_labels),
                    )
            except Exception as exc:
                logger.warning(
                    "[预标注] 项目 %s 同步小模型标签到任务失败（继续预标注）: %s",
                    project_id,
                    exc,
                    exc_info=True,
                )
        except Exception as exc:
            logger.error("[预标注] 项目 %s 等待小模型服务异常: %s", project_id, exc, exc_info=True)
            transition_project_to_annotating(project)
            return
    elif small_model_enabled and not small_model_api_url:
        logger.error(f"[预标注] 项目 {project_id} 小模型服务等待后仍无 API 地址")
        transition_project_to_annotating(project)
        return

    # 获取系统提示词（仅启用大模型时必需）
    system_prompt = project.pre_annotate_system_prompt
    if llm_enabled and not system_prompt:
        logger.error(f"[预标注] 项目 {project_id} 系统提示词为空")
        transition_project_to_annotating(project)
        return

    # 获取 host_url（用于将 local-storage:// 路径转换为绝对地址）
    host_url = _get_host_url()
    data_root_dir = getattr(settings, 'DATA_ROOT_DIR', None) or settings.MEDIA_ROOT

    # 获取 API Key
    import os
    api_key = task_config.get('preannotation_api_key') or os.environ.get('DASHSCOPE_API_KEY') or os.environ.get('OPENAI_API_KEY')
    api_base = (
        task_config.get('preannotation_api_base')
        or task_config.get('preannotation_base_url')
        or os.environ.get('PREANNOTATION_API_BASE')
        or ''
    ).strip() or None

    predictor = None
    model_name = ''
    if llm_enabled:
        # 构建模型名称：如果 preannotation_model 不包含前缀，默认使用 dashscope/
        model_name = preannotation_model
        if '/' not in model_name:
            model_name = f"dashscope/{model_name}"

        # 创建大模型预测器
        from pre_annotate.predictor import PreAnnotatePredictor
        predictor = PreAnnotatePredictor(
            system_prompt=system_prompt,
            host_url=host_url,
            model=model_name,
            api_key=api_key,
            base_url=api_base,
            data_root_dir=data_root_dir,
        )

    # 预标注操作用户统一命名为“预标注员”
    pre_annotate_user = _get_or_create_pre_annotate_user(
        actor_name='预标注员',
        organization=project.organization,
    )

    logger.info(
        f"[预标注] 开始处理项目 {project_id}，"
        f"llm_enabled={llm_enabled}, small_model_enabled={small_model_enabled}, "
        f"llm_model={model_name or '-'}, small_api={small_model_api_url or '-'}"
    )

    # 遗留 processing 子任务仅在预标注服务进程启动时统一恢复（见 service.start_service）

    # 分批处理
    total_processed = 0
    total_success = 0
    total_failed = 0
    small_model_session = None
    if small_model_enabled:
        try:
            import requests
            small_model_session = requests.Session()
            small_model_session.trust_env = False
        except Exception:
            small_model_session = None

    try:
        while True:
            # 每批处理前检查：任务可能被重置/回退，不再允许旧线程继续回写
            if not _is_project_pre_annotating(project):
                return

            # 查询待处理的子任务（pre_annotate_status 为 pending 的）
            pending_tasks = Task.objects.filter(
                project_id=project_id,
                pre_annotate_status=PreAnnotateStatusChoices.PENDING,
            ).order_by('id')[:BATCH_SIZE]

            pending_list = list(pending_tasks)
            if not pending_list:
                processing_left = Task.objects.filter(
                    project_id=project_id,
                    pre_annotate_status=PreAnnotateStatusChoices.PROCESSING,
                ).count()
                if processing_left:
                    logger.warning(
                        "[预标注] 项目 %s 无 pending 子任务但仍有 %s 个 processing，"
                        "可能与其他 worker 并发，本线程退出且不切换项目状态",
                        project_id,
                        processing_left,
                    )
                    return
                logger.info(f"[预标注] 项目 {project_id} 没有更多待处理子任务")
                break

            effective_small_model_api_url = _resolve_effective_small_model_api_url(
                configured_api_url=small_model_api_url,
                service=small_model_service,
                project=project,
            ) if small_model_enabled else ''

            for task in pending_list:
                # 每个任务开始前再次检查，确保重置后尽快停机
                if not _is_project_pre_annotating(project):
                    logger.info(
                        f"[预标注] 项目 {project_id} 状态已变更，"
                        f"中断当前批次剩余 {len(pending_list)} 个任务处理"
                    )
                    return
                success = _process_single_task(
                    task=task,
                    predictor=predictor,
                    llm_enabled=llm_enabled,
                    small_model_enabled=small_model_enabled,
                    effective_small_model_api_url=effective_small_model_api_url,
                    small_model_service=small_model_service,
                    pre_annotate_user=pre_annotate_user,
                    project=project,
                    host_url=host_url,
                    data_root_dir=data_root_dir,
                    max_retries=DEFAULT_MAX_RETRIES,
                    small_model_session=small_model_session,
                )
                total_processed += 1
                if success:
                    total_success += 1
                else:
                    total_failed += 1

            logger.info(
                f"[预标注] 项目 {project_id} 批次完成: "
                f"已处理={total_processed}, 成功={total_success}, 失败={total_failed}"
            )
    finally:
        if small_model_session is not None:
            try:
                small_model_session.close()
            except Exception:
                pass

    logger.info(
        f"[预标注] 项目 {project_id} 全部完成: "
        f"总计={total_processed}, 成功={total_success}, 失败={total_failed}"
    )

    # 全部完成，切换项目状态为"标注中"
    transition_project_to_annotating(project)


def _is_project_pre_annotating(project) -> bool:
    """
    刷新并检查项目是否仍处于“预标注”状态。
    重置/回退后必须尽快停止旧线程，避免继续重试和回写。
    """
    from projects.choices import ProjectStatusChoices

    project_id = getattr(project, 'id', 'unknown')
    try:
        project.refresh_from_db(fields=['project_status'])
    except Exception:
        try:
            project.refresh_from_db()
        except Exception as exc:
            logger.warning(f"[预标注] 项目 {project_id} 刷新状态失败，终止线程: {exc}")
            return False

    if project.project_status != ProjectStatusChoices.PRE_ANNOTATING:
        logger.info(
            f"[预标注] 项目 {project_id} 状态已变更为 {project.project_status}，"
            f"终止预标注线程且不再切换状态"
        )
        return False
    return True


def _process_single_task(
    task,
    predictor,
    llm_enabled: bool,
    small_model_enabled: bool,
    effective_small_model_api_url: str,
    small_model_service,
    pre_annotate_user,
    project,
    host_url: Optional[str] = None,
    data_root_dir: Optional[str] = None,
    max_retries: int = DEFAULT_MAX_RETRIES,
    small_model_session=None,
) -> bool:
    """
    处理单个子任务的预标注，支持重试。

    :return: True 如果成功，False 如果失败
    """
    from django.db import transaction
    from tasks.models import Task, Annotation
    from tasks.choices import PreAnnotateStatusChoices

    if not _is_project_pre_annotating(project):
        logger.info(f"[预标注] 任务 {getattr(task, 'id', 'unknown')} 跳过：项目已非预标注状态")
        return False

    # 任务可能在重置流程中被删除；先刷新，避免旧线程对已删除任务写入旧结果。
    try:
        task.refresh_from_db()
    except Task.DoesNotExist:
        logger.info(f"[预标注] 任务 {getattr(task, 'id', 'unknown')} 已删除，跳过处理")
        return False

    # 原子抢占：仅允许 pending -> processing，避免并发/多进程重复处理同一子任务
    with _sqlite_write_context():
        claimed = Task.objects.filter(
            pk=task.pk,
            pre_annotate_status=PreAnnotateStatusChoices.PENDING,
        ).update(
            pre_annotate_status=PreAnnotateStatusChoices.PROCESSING,
        )
    if claimed == 0:
        logger.info(
            f"[预标注] 任务 {task.id} 已被其他线程处理或状态已变更，跳过本次执行"
        )
        return False

    # 提取待标注输入（图片或文本）
    task_input, input_kind = _extract_task_input(task)
    if not task_input:
        logger.warning(f"[预标注] 任务 {task.id} 无法提取待标注输入")
        with _sqlite_write_context():
            Task.objects.filter(pk=task.pk).update(
                pre_annotate_status=PreAnnotateStatusChoices.FAILED,
                pre_annotate_error="无法从任务数据中提取待标注内容（图片或文本）",
            )
        return False

    # 重试调用大模型
    last_error = None
    for attempt in range(1, max_retries + 1):
        # 每次重试前检查，避免重置后继续调用模型
        if not _is_project_pre_annotating(project):
            logger.info(
                f"[预标注] 任务 {task.id} 第 {attempt}/{max_retries} 次前终止："
                f"项目已非预标注状态"
            )
            return False
        try:
            result = []
            errors = []
            pdf2md_meta = None
            if llm_enabled and predictor is not None:
                try:
                    llm_result = predictor.predict(task_input, input_kind=input_kind)
                    if isinstance(llm_result, list):
                        result.extend(llm_result)
                except Exception as e:
                    errors.append(f"大模型调用失败: {e}")

            if small_model_enabled and effective_small_model_api_url:
                try:
                    small_begin = time.perf_counter()
                    logger.debug(
                        "[预标注] 小模型推理开始: task_id=%s, url=%s",
                        task.id,
                        effective_small_model_api_url,
                    )
                    small_predict = _predict_with_small_model(
                        api_url=effective_small_model_api_url,
                        task=task,
                        project=project,
                        service=small_model_service,
                        host_url=host_url,
                        data_root_dir=data_root_dir,
                        session=small_model_session,
                    )
                    small_result = (
                        small_predict.get('results')
                        if isinstance(small_predict, dict)
                        else small_predict
                    )
                    pdf2md_meta = (
                        small_predict.get('pdf2md_meta')
                        if isinstance(small_predict, dict)
                        else None
                    )
                    small_elapsed = time.perf_counter() - small_begin
                    if small_elapsed >= 1.0:
                        logger.info(
                            "[预标注] 小模型推理耗时: task_id=%s, elapsed=%.2fs, result_count=%s",
                            task.id,
                            small_elapsed,
                            len(small_result) if isinstance(small_result, list) else 'n/a',
                        )
                    if isinstance(small_result, list):
                        try:
                            from projects.label_config_extend import (
                                extend_project_labels_from_prediction_results,
                            )

                            extend_project_labels_from_prediction_results(project, small_result)
                        except Exception as label_exc:
                            logger.warning(
                                "[预标注] 小模型结果标签并入任务失败: project_id=%s, task_id=%s, %s",
                                project.id,
                                task.id,
                                label_exc,
                            )
                        result.extend(small_result)
                except Exception as e:
                    errors.append(f"小模型调用失败: {e}")

            if errors and result:
                logger.warning(
                    "[预标注] 任务 %s 部分模型失败但已有结果: %s",
                    task.id,
                    "; ".join(errors),
                )
            if not result and errors and not _has_pdf2md_preannotation_output(pdf2md_meta):
                raise RuntimeError("; ".join(errors))
            if errors and _has_pdf2md_preannotation_output(pdf2md_meta):
                logger.warning(
                    "[预标注] 任务 %s 大模型失败但 pdf2md 专项 AI 模型已成功: %s",
                    task.id,
                    "; ".join(errors),
                )

            from pre_annotate.result_utils import (
                normalize_prediction_result_scores,
                normalize_text_span_offsets,
            )

            result = normalize_prediction_result_scores(result)
            if input_kind == 'text':
                result = normalize_text_span_offsets(
                    result,
                    label_config=getattr(project, 'label_config', '') or '',
                    task_data=task.data or {},
                    fallback_text=task_input or '',
                )
            image_input = task_input if input_kind == "image" else None
            result = _sanitize_prediction_results(
                result=result,
                image_input=image_input,
                host_url=host_url,
                data_root_dir=data_root_dir,
            )
            if input_kind == "image":
                result = _restore_prediction_to_original_image_coords(
                    result=result,
                    image_input=image_input,
                    host_url=host_url,
                    data_root_dir=data_root_dir,
                    inference_image_mode=PRE_ANNOTATE_IMAGE_MODE,
                )

            # 推理后、回写前再次检查，防止重置后继续落库
            if not _is_project_pre_annotating(project):
                logger.info(f"[预标注] 任务 {task.id} 推理完成后终止回写：项目已非预标注状态")
                return False

            if not result:
                # 无推理框时也创建空 Prediction；pdf2md 同步与操作记录同一事务
                with _sqlite_write_context():
                    with transaction.atomic():
                        _sync_pdf2md_preannotation_outputs(
                            task, project, result=[], pdf2md_meta=pdf2md_meta
                        )
                        _save_pre_annotation_result(
                            task, [], pre_annotate_user, project, pdf2md_meta=pdf2md_meta
                        )
                        Task.objects.filter(pk=task.pk).update(
                            pre_annotate_status=PreAnnotateStatusChoices.SUCCESS,
                            pre_annotate_result=[],
                            pre_annotate_error=None,
                        )
                logger.info(f"[预标注] 任务 {task.id} 推理无标注框，已保存空 Annotation")
                return True

            # 写入预标注结果到数据库
            # pdf2md 同步 / Prediction / 操作记录 / 任务状态在同一事务提交
            with _sqlite_write_context():
                with transaction.atomic():
                    _sync_pdf2md_preannotation_outputs(
                        task, project, result=result, pdf2md_meta=pdf2md_meta
                    )
                    _save_pre_annotation_result(
                        task, result, pre_annotate_user, project, pdf2md_meta=pdf2md_meta
                    )

                    # 更新子任务状态
                    Task.objects.filter(pk=task.pk).update(
                        pre_annotate_status=PreAnnotateStatusChoices.SUCCESS,
                        pre_annotate_result=result,
                        pre_annotate_error=None,
                    )

            logger.info(f"[预标注] 任务 {task.id} 成功，结果数: {len(result)}")
            return True

        except Exception as e:
            last_error = str(e)
            is_db_locked = _is_database_locked_error(e)
            logger.warning(
                f"[预标注] 任务 {task.id} 第 {attempt}/{max_retries} 次尝试失败: {e}"
            )
            # 异常后立刻检查：即使数据库锁等错误，也应在重置后立即停止后续重试
            if not _is_project_pre_annotating(project):
                logger.info(
                    f"[预标注] 任务 {task.id} 异常后终止重试：项目已非预标注状态"
                )
                return False
            if attempt < max_retries:
                # 数据库锁冲突采用更长退避并加入抖动，降低并发写重试碰撞概率
                if is_db_locked:
                    sleep_sec = (RETRY_DELAY * attempt) + random.uniform(0.3, 1.2)
                    logger.warning(
                        f"[预标注] 任务 {task.id} 遇到数据库锁冲突，"
                        f"将在 {sleep_sec:.2f}s 后重试"
                    )
                else:
                    sleep_sec = RETRY_DELAY * attempt
                time.sleep(sleep_sec)

    # 重试全部失败
    logger.error(f"[预标注] 任务 {task.id} 重试 {max_retries} 次后失败: {last_error}")
    with _sqlite_write_context():
        Task.objects.filter(pk=task.pk).update(
            pre_annotate_status=PreAnnotateStatusChoices.FAILED,
            pre_annotate_error=f"重试 {max_retries} 次后失败: {last_error}",
        )
    return False


def recover_stale_processing_tasks(project_id: int) -> int:
    """
    将遗留的 processing 子任务回退为 pending（仅应在预标注服务启动时调用）。
    """
    from tasks.models import Task
    from tasks.choices import PreAnnotateStatusChoices

    updated = Task.objects.filter(
        project_id=project_id,
        pre_annotate_status=PreAnnotateStatusChoices.PROCESSING,
    ).update(
        pre_annotate_status=PreAnnotateStatusChoices.PENDING,
    )

    if updated:
        logger.warning(
            "[预标注] 项目 %s 检测到 %s 个遗留 processing 任务，已回退为 pending",
            project_id,
            updated,
        )
    return updated


def _recover_stale_processing_tasks(project_id: int) -> int:
    """兼容旧调用名。"""
    return recover_stale_processing_tasks(project_id)


# 与 core.label_config.extract_data_types / 数据列表 project.data_types 对齐的对象标签分类
_MEDIA_OBJECT_TAGS = frozenset({'Image', 'Video', 'Audio', 'AudioPlus'})
_TEXT_OBJECT_TAGS = frozenset({'Text', 'HyperText', 'Paragraphs', 'List', 'Chat', 'Table', 'PDF'})
# 任务构建时写入的元数据字段，非标注界面绑定字段，不参与预标注输入提取
_TASK_DATA_META_KEYS = frozenset({
    'data_file',
    'file_suffix',
    'text_render_type',
    'data_file_content',
    'markdown_text',
    'code_text',
    'code_language',
})
_LEGACY_IMAGE_FIELD_KEYS = ('image', 'img', 'photo', 'picture')


def _get_labeled_data_types(label_config: str) -> dict[str, str]:
    """与 project.data_types、数据列表列定义同源：从 label_config 解析字段→对象标签类型。"""
    if not label_config or not str(label_config).strip():
        return {}
    try:
        from core.label_config import extract_data_types

        return extract_data_types(label_config) or {}
    except Exception as exc:
        logger.debug('[预标注] 解析 label_config data_types 失败: %s', exc)
        return {}


def _classify_object_tag(tag_type: str) -> str:
    """返回 ``media``、``text`` 或 ``other``。"""
    normalized = str(tag_type or '').strip()
    if normalized in _MEDIA_OBJECT_TAGS:
        return 'media'
    if normalized in _TEXT_OBJECT_TAGS:
        return 'text'
    return 'other'


def _extract_task_input(task) -> tuple[Optional[str], str]:
    """
    从子任务 data 与标注界面定义中提取待标注输入。
    字段解析与数据列表、标注页一致，复用 ``extract_data_types(label_config)``。

    :return: (input_value, input_kind)，input_kind 为 ``image``、``text`` 或空字符串
    """
    data = task.data or {}
    label_config = ''
    try:
        project = task.project
        if project and project.label_config:
            label_config = project.label_config
    except Exception:
        pass

    data_types = _get_labeled_data_types(label_config)
    if data_types:
        media_value = _extract_media_input_from_typed_fields(data, data_types)
        if media_value:
            return media_value, 'image'

        text_value = _extract_text_input_from_typed_fields(data, data_types)
        if text_value:
            return text_value, 'text'

        other_value = _extract_other_input_from_typed_fields(data, data_types)
        if other_value:
            return other_value, 'text'

        return None, ''

    return _extract_task_input_legacy(data, label_config)


def _extract_media_input_from_typed_fields(data: dict, data_types: dict[str, str]) -> Optional[str]:
    for field_name, tag_type in data_types.items():
        if _classify_object_tag(tag_type) != 'media':
            continue
        value = data.get(field_name)
        if isinstance(value, str) and value.strip() and _is_media_like_value(value):
            return value.strip()
    return None


def _extract_text_input_from_typed_fields(data: dict, data_types: dict[str, str]) -> Optional[str]:
    text_parts: list[str] = []
    for field_name, tag_type in data_types.items():
        if _classify_object_tag(tag_type) != 'text':
            continue
        formatted = _format_field_value_for_llm(data.get(field_name))
        if formatted:
            text_parts.append(f'[{field_name}]\n{formatted}')
    if text_parts:
        return '\n\n'.join(text_parts)
    return None


def _extract_other_input_from_typed_fields(data: dict, data_types: dict[str, str]) -> Optional[str]:
    """TimeSeries / PointCloud 等：媒体 URL 走 image，否则序列化为文本。"""
    for field_name, tag_type in data_types.items():
        if _classify_object_tag(tag_type) != 'other':
            continue
        value = data.get(field_name)
        if isinstance(value, str) and value.strip() and _is_media_like_value(value):
            return value.strip()
        formatted = _format_field_value_for_llm(value)
        if formatted:
            return f'[{field_name}]\n{formatted}'
    return None


def _extract_task_input_legacy(data: dict, label_config: str) -> tuple[Optional[str], str]:
    """label_config 不可解析时的兼容逻辑。"""
    for key in _LEGACY_IMAGE_FIELD_KEYS:
        value = data.get(key)
        if isinstance(value, str) and value.strip() and _is_media_like_value(value):
            return value.strip(), 'image'

    if label_config:
        match = re.search(r'<Image[^>]+value=["\']\$([^"\']+)["\']', label_config, re.IGNORECASE)
        if match:
            value = data.get(match.group(1))
            if isinstance(value, str) and value.strip() and _is_media_like_value(value):
                return value.strip(), 'image'

    for key, value in data.items():
        if key in _TASK_DATA_META_KEYS:
            continue
        if isinstance(value, str) and value.strip() and _is_media_like_value(value):
            return value.strip(), 'image'

    text_parts: list[str] = []
    for field_name in _extract_labeled_object_fields(label_config, tuple(_TEXT_OBJECT_TAGS)):
        formatted = _format_field_value_for_llm(data.get(field_name))
        if formatted:
            text_parts.append(f'[{field_name}]\n{formatted}')
    if text_parts:
        return '\n\n'.join(text_parts), 'text'

    for key, value in data.items():
        if key in _TASK_DATA_META_KEYS:
            continue
        if isinstance(value, str) and value.strip() and not _is_media_like_value(value):
            return value.strip(), 'text'
        formatted = _format_field_value_for_llm(value)
        if formatted:
            return formatted, 'text'

    return None, ''


def _format_field_value_for_llm(value) -> Optional[str]:
    """将 task.data 字段格式化为可送入大模型的文本。"""
    if value is None:
        return None
    if isinstance(value, str):
        text = value.strip()
        return text or None
    if isinstance(value, (dict, list)):
        try:
            return json.dumps(value, ensure_ascii=False, indent=2)
        except (TypeError, ValueError):
            return str(value)
    if isinstance(value, (int, float, bool)):
        return str(value)
    return None


def _extract_labeled_object_fields(label_config: str, tag_names: tuple[str, ...]) -> list[str]:
    """从 label_config 解析指定对象标签绑定的 data 字段名（去重保序）。"""
    fields: list[str] = []
    seen: set[str] = set()
    if not label_config:
        return fields
    for tag_name in tag_names:
        pattern = rf'<{tag_name}[^>]*\svalue=["\']\$([^"\']+)["\']'
        for match in re.finditer(pattern, label_config, flags=re.IGNORECASE):
            field_name = match.group(1)
            if field_name not in seen:
                seen.add(field_name)
                fields.append(field_name)
    return fields


def _extract_text_from_task(task) -> Optional[str]:
    """兼容旧调用：仅返回文本类输入。"""
    value, kind = _extract_task_input(task)
    return value if kind == 'text' else None


def _extract_image_from_task(task) -> Optional[str]:
    """
    从子任务的 data 字段中提取图片/媒体路径（与 label_config 对象标签一致）。
    """
    value, kind = _extract_task_input(task)
    return value if kind == 'image' else None


def _has_pdf2md_preannotation_output(pdf2md_meta: Optional[dict]) -> bool:
    """pdf 转 md 预标注是否已有可落库的 Markdown 内容。"""
    if not isinstance(pdf2md_meta, dict) or not pdf2md_meta:
        return False
    markdown = pdf2md_meta.get('markdown_text') or pdf2md_meta.get('text') or ''
    return bool(str(markdown or '').strip())


def _extract_markdown_from_prediction_result(result: list) -> Optional[str]:
    """从 Prediction/预标注 result 中提取 Markdown 正文（兼容旧版 pdf2md 服务）。"""
    for item in result or []:
        if not isinstance(item, dict):
            continue
        if str(item.get('type') or '').lower() not in ('textarea', 'text'):
            continue
        value = item.get('value') or {}
        text = value.get('text')
        if isinstance(text, list):
            text = text[0] if text else ''
        if isinstance(text, str) and text.strip():
            return text
    return None


def _resolve_pdf2md_data_source_id(task_data: dict) -> Optional[int]:
    import re

    raw = (task_data or {}).get('text_info_data_source_id')
    if raw not in (None, ''):
        try:
            return int(raw)
        except (TypeError, ValueError):
            pass
    for key in ('pdf', 'pdf_data_file', 'data_file'):
        value = str((task_data or {}).get(key) or '')
        match = re.search(r'data-sources/(\d+)/', unquote(value))
        if match:
            return int(match.group(1))
    return None


def _format_converted_local_path(data_source_id: int, abs_path: Path, output_dir: Path) -> str:
    try:
        rel = abs_path.resolve().relative_to(output_dir.resolve()).as_posix()
    except ValueError:
        rel = abs_path.name
    base = f'data-sources/{data_source_id}/converted'
    if 'projects' in output_dir.resolve().parts:
        project_part = output_dir.name
        return f'local-storage://{base}/projects/{project_part}/{rel}'
    return f'local-storage://{base}/{rel}'


def _build_pdf2md_meta_from_converted_dir(task, project) -> Optional[dict]:
    """predict 响应丢失 pdf2md_meta 时，从已落盘的 converted 目录回填。"""
    from django.conf import settings

    data = dict(task.data or {})
    ds_id = _resolve_pdf2md_data_source_id(data)
    if not ds_id or not getattr(project, 'id', None):
        return None

    root = getattr(settings, 'DATA_ROOT_DIR', None)
    if not root:
        return None

    output_dir = Path(root) / f'data-sources/{ds_id}/converted/projects/{project.id}'
    if not output_dir.is_dir():
        return None

    pdf_url = str(data.get('pdf') or data.get('pdf_data_file') or data.get('data_file') or '')
    pdf_name = Path(unquote(pdf_url.replace('local-storage://', ''))).name if pdf_url else ''
    pdf_stem = Path(pdf_name).stem if pdf_name else ''

    md_path = None
    for path in sorted(output_dir.glob('*.md')):
        stem = path.stem
        if pdf_stem and (stem == pdf_stem or stem.endswith(f'-{pdf_stem}')):
            md_path = path
            break
    if md_path is None or not md_path.is_file():
        return None

    try:
        from data_sources.pdf_conversion import _collect_markdown_attachment_paths

        pdf_abs = None
        if pdf_name:
            candidate = Path(root) / f'data-sources/{ds_id}' / pdf_name
            if candidate.is_file():
                pdf_abs = candidate
        attachment_paths = _collect_markdown_attachment_paths(output_dir, md_path, pdf_abs)
    except Exception:
        attachment_paths = []

    md_url = _format_converted_local_path(ds_id, md_path, output_dir)
    attachment_urls = [
        _format_converted_local_path(ds_id, path, output_dir) for path in attachment_paths
    ]

    try:
        markdown = md_path.read_text(encoding='utf-8')
    except Exception as exc:
        logger.warning(
            '[预标注] 读取 converted Markdown 失败: task_id=%s, path=%s, %s',
            task.id,
            md_path,
            exc,
        )
        return None

    if attachment_urls:
        try:
            from data_sources.models import DataSource
            from projects.text_info_markdown import rewrite_markdown_asset_urls

            data_source = DataSource.objects.filter(id=ds_id).first()
            if data_source:
                markdown = rewrite_markdown_asset_urls(markdown, md_url, data_source)
        except Exception as exc:
            logger.warning(
                '[预标注] converted Markdown URL 重写失败: task_id=%s, %s',
                task.id,
                exc,
            )

    logger.info(
        '[预标注] 从 converted 目录回填 pdf2md_meta: task_id=%s, md=%s, attachments=%s',
        task.id,
        md_path.name,
        len(attachment_urls),
    )
    return {
        'markdown_text': markdown,
        'text': markdown,
        'data_file_content': markdown,
        'markdown_data_file': md_url,
        'data_file': md_url,
        'markdown_attachments': attachment_urls,
        'text_info_converted': True,
        'file_suffix': 'md',
        'text_render_type': 'markdown',
    }


def _sync_pdf2md_preannotation_outputs(
    task,
    project,
    *,
    result: list,
    pdf2md_meta: Optional[dict],
) -> None:
    """pdf2md 预标注：同步 task.data，兼容 pdf2md_meta 与旧版 textarea result。"""
    if not _has_pdf2md_preannotation_output(pdf2md_meta):
        pdf2md_meta = _build_pdf2md_meta_from_converted_dir(task, project)
    if _has_pdf2md_preannotation_output(pdf2md_meta):
        _sync_pdf2md_preannotation_task_data(task, project, pdf2md_meta)
        return

    markdown = _extract_markdown_from_prediction_result(result)
    if not markdown:
        return

    _sync_pdf2md_preannotation_task_data(
        task,
        project,
        {
            'markdown_text': markdown,
            'text': markdown,
            'data_file_content': markdown,
            'text_render_type': 'markdown',
        },
    )


def _save_pre_annotation_result(
    task,
    result: list,
    pre_annotate_user,
    project,
    pdf2md_meta: Optional[dict] = None,
):
    """
    将预标注结果写入数据库为 Prediction（不占用标注 overlap），供标注员直接确认提交。
    """
    from tasks.models import Prediction, TaskOperationLog

    # 为每个结果项添加唯一 id（Label Studio 需要）
    import uuid
    for item in (result or []):
        if 'id' not in item:
            item['id'] = str(uuid.uuid4())[:8]

    # 创建 Prediction 记录
    save_begin = time.perf_counter()
    prediction = Prediction.objects.create(
        task=task,
        project=project,
        result=(result or []),
        model_version='pre_annotate',
    )

    extra_data = {
        'prediction_id': prediction.id,
        'task_status': str(task.task_status),
        'source': 'pre_annotate',
    }
    markdown_from_result = _extract_markdown_from_prediction_result(result)
    if _has_pdf2md_preannotation_output(pdf2md_meta):
        extra_data['source'] = 'pdf2md_pre_annotate'
        extra_data['pdf2md'] = True
        markdown = pdf2md_meta.get('markdown_text') or pdf2md_meta.get('text') or ''
        extra_data['markdown_length'] = len(str(markdown))
    elif markdown_from_result:
        extra_data['source'] = 'pdf2md_pre_annotate'
        extra_data['pdf2md'] = True
        extra_data['markdown_length'] = len(markdown_from_result)

    # 写入子任务操作记录，供"操作记录"Tab 展示
    TaskOperationLog.objects.create(
        task=task,
        project=project,
        user=pre_annotate_user,
        action='annotation_pre_annotated',
        extra_data=extra_data,
    )

    save_elapsed = time.perf_counter() - save_begin
    logger.debug(f"[预标注] 任务 {task.id} 预测结果已保存，prediction_id={prediction.id}")
    if save_elapsed >= 0.5:
        logger.info(
            "[预标注] 结果入库耗时: task_id=%s, prediction_id=%s, elapsed=%.2fs, result_count=%s",
            task.id,
            prediction.id,
            save_elapsed,
            len(result or []),
        )


COCO_ZH_TO_EN = {
    '人': 'person', '自行车': 'bicycle', '汽车': 'car', '摩托车': 'motorcycle', '飞机': 'airplane',
    '公交车': 'bus', '火车': 'train', '卡车': 'truck', '船': 'boat', '红绿灯': 'traffic light',
    '消防栓': 'fire hydrant', '停车标志': 'stop sign', '停车计时器': 'parking meter', '长椅': 'bench',
    '鸟': 'bird', '猫': 'cat', '狗': 'dog', '马': 'horse', '羊': 'sheep', '牛': 'cow',
    '大象': 'elephant', '熊': 'bear', '斑马': 'zebra', '长颈鹿': 'giraffe', '背包': 'backpack',
    '雨伞': 'umbrella', '手提包': 'handbag', '领带': 'tie', '行李箱': 'suitcase', '飞盘': 'frisbee',
}


_STORAGE_PREFIXES = (
    'local-storage://',
    'sftp-storage://',
    'ftp-storage://',
    'minio-storage://',
)


def _is_media_like_value(value: str) -> bool:
    if not isinstance(value, str):
        return False
    return (
        any(value.startswith(p) for p in _STORAGE_PREFIXES)
        or value.startswith('http://')
        or value.startswith('https://')
        or value.endswith(('.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.mp4', '.avi', '.mov'))
    )


def _extract_object_value_fields(label_config: str) -> list[str]:
    """与数据列表列字段一致：返回 label_config 绑定的 task.data 字段名（去重保序）。"""
    data_types = _get_labeled_data_types(label_config)
    if data_types:
        return list(data_types.keys())
    media_tags = ('Image', 'Video', 'Audio')
    text_tags = tuple(_TEXT_OBJECT_TAGS)
    fields: list[str] = []
    fields.extend(_extract_labeled_object_fields(label_config, media_tags))
    for item in _extract_labeled_object_fields(label_config, text_tags):
        if item not in fields:
            fields.append(item)
    return fields


def _ensure_pdf2md_task_data_fields(task_data: dict, project) -> dict:
    """补齐 pdf2md 持久化所需的数据源字段（兼容历史 PDF 任务）。"""
    data = copy.deepcopy(task_data or {})
    if data.get('text_info_data_source_id'):
        return data

    import re

    for value in data.values():
        if not isinstance(value, str):
            continue
        match = re.search(r'data-sources/(\d+)/', value)
        if match:
            data['text_info_data_source_id'] = int(match.group(1))
            break

    if not data.get('text_info_data_source_id'):
        try:
            from projects.text_info_markdown import _resolve_data_source_for_project

            data_source = _resolve_data_source_for_project(project, data)
            if data_source:
                data['text_info_data_source_id'] = getattr(data_source, 'id', None)
                data.setdefault('text_info_storage_type', getattr(data_source, 'storage_type', None))
        except Exception:
            pass
    return data


def _normalize_task_data_for_small_model(task_data: dict, label_config: str) -> dict:
    normalized = copy.deepcopy(task_data or {})
    object_fields = _extract_object_value_fields(label_config)
    if not object_fields:
        return normalized

    # 找到可复用的媒体路径
    media_value = None
    for key in object_fields:
        value = normalized.get(key)
        if isinstance(value, str) and _is_media_like_value(value):
            media_value = value
            break
    if media_value is None:
        for value in normalized.values():
            if isinstance(value, str) and _is_media_like_value(value):
                media_value = value
                break

    if media_value is None:
        return normalized

    # 补齐模板对象字段（如 $image）
    for key in object_fields:
        if not normalized.get(key):
            normalized[key] = media_value
    return normalized


def _build_network_storage_preview_url(
    host_url: str,
    raw_path: str,
    storage_type: str,
    data_source_id: str,
    image_mode: str = 'original',
) -> str:
    host = host_url.rstrip('/')
    encoded_path = quote(raw_path, safe='/')
    url = (
        f"{host}/api/data-sources/files/preview/"
        f"?path={encoded_path}&storage_type={storage_type}&data_source_id={data_source_id}"
    )
    if image_mode and image_mode != 'original':
        url += f"&image_mode={image_mode}"
    return url


def _download_network_file_to_local(
    path: str,
    prefix: str,
    storage_type: str,
) -> Optional[str]:
    """Download file from SFTP/FTP/MinIO to a local temp file, return local path.

    The small model (YOLO) needs a local file path, not base64 or a URL.
    """
    import tempfile

    content = path[len(prefix):]
    if '/' not in content:
        return None
    ds_id_str, _ = content.split('/', 1)
    try:
        ds_id = int(ds_id_str)
    except (ValueError, TypeError):
        return None

    try:
        from data_sources.models import DataSource
        data_source = DataSource.objects.get(id=ds_id)
    except Exception:
        logger.warning(f'网络存储文件下载失败: 数据源 {ds_id_str} 不存在')
        return None

    raw_bytes = None
    try:
        if storage_type == 'sftp':
            from data_sources.utils import _read_sftp_file_bytes
            raw_bytes = _read_sftp_file_bytes(data_source, path)
        elif storage_type == 'ftp':
            from data_sources.utils import _read_ftp_file_bytes
            raw_bytes = _read_ftp_file_bytes(data_source, path)
        elif storage_type == 'minio':
            from data_sources.utils import _read_minio_object_bytes
            raw_bytes = _read_minio_object_bytes(data_source, path)
    except Exception as exc:
        logger.warning(f'网络存储文件下载失败: {path}: {exc}')
        return None

    if raw_bytes is None:
        logger.warning(f'网络存储文件下载为空: {path}')
        return None

    ext = Path(path).suffix or '.tmp'
    try:
        fd, tmp_path = tempfile.mkstemp(suffix=ext, prefix='pre_annotate_')
        with os.fdopen(fd, 'wb') as f:
            f.write(raw_bytes)
        return tmp_path
    except Exception as exc:
        logger.warning(f'网络存储文件写入临时文件失败: {path}: {exc}')
        return None


def _resolve_small_model_media_value(
    value: str,
    host_url: Optional[str],
    data_root_dir: Optional[str],
    image_mode: str = PRE_ANNOTATE_IMAGE_MODE,
) -> str:
    """
    小模型服务媒体路径归一化：
    - local-storage:// -> 本地绝对路径（优先，按 image_mode 解析变体）
    - sftp-storage:// / ftp-storage:// / minio-storage:// -> preview URL
    - 解析失败时回退 preview URL（若 host_url 可用）
    """
    if not isinstance(value, str):
        return value
    raw = value.strip()

    network_prefixes = {
        'sftp-storage://': 'sftp',
        'ftp-storage://': 'ftp',
        'minio-storage://': 'minio',
    }
    for prefix, storage_type in network_prefixes.items():
        if raw.startswith(prefix):
            local_path = _download_network_file_to_local(raw, prefix, storage_type)
            if local_path:
                return local_path
            return raw

    if not raw.startswith('local-storage://'):
        return raw

    relative_path = raw.replace('local-storage://', '', 1)
    if not relative_path:
        return raw

    # 1) 尝试 data source 解析
    try:
        from data_sources.local_storage_access import resolve_local_storage_path
        from data_sources.image_variants import resolve_image_path_for_mode
        local_path = resolve_local_storage_path(raw)
        if local_path.exists() and local_path.is_file():
            local_path = resolve_image_path_for_mode(local_path, image_mode)
            return str(local_path)
    except Exception:
        pass

    # 2) 尝试 data_root_dir 拼接
    if data_root_dir:
        local_path = Path(data_root_dir).resolve() / relative_path
        if local_path.exists() and local_path.is_file():
            try:
                from data_sources.image_variants import resolve_image_path_for_mode
                local_path = resolve_image_path_for_mode(local_path, image_mode)
            except Exception:
                pass
            return str(local_path)

    # 3) 回退 preview URL
    if host_url:
        host = host_url.rstrip('/')
        encoded_path = quote(relative_path, safe='/')
        if image_mode and image_mode != 'original':
            return f"{host}/api/data-sources/local-storage/preview/?path={encoded_path}&image_mode={image_mode}"
        return f"{host}/api/data-sources/local-storage/preview/?path={encoded_path}"
    return raw


def _auto_enrich_label_config(label_config: str, model_type: str = '') -> str:
    """
    自动补齐 predicted_values，降低模板与模型标签映射的强约束：
    1) 若标签未配置 predicted_values，默认回填为标签本身（同名映射）
    2) 对 YOLO 额外尝试中文标签 -> COCO 英文标签映射
    仅用于小模型请求体，不回写项目配置。
    """
    if not label_config:
        return label_config
    try:
        root = ET.fromstring(label_config)
    except ET.ParseError:
        return label_config

    is_yolo = (model_type or '').strip().lower() == 'yolo'
    zh_to_en = {k.strip().lower(): v for k, v in COCO_ZH_TO_EN.items()} if is_yolo else {}
    changed = False
    for elem in root.iter():
        tag = (elem.tag or '').split('}')[-1]
        if tag not in {'Label', 'Choice'}:
            continue
        if elem.attrib.get('predicted_values'):
            continue
        raw_value = (elem.attrib.get('value') or '').strip()
        if not raw_value:
            continue
        val_lower = raw_value.lower()
        mapped = zh_to_en.get(val_lower)
        if not mapped:
            # 默认同名映射：未配置映射关系时，假定模板标签名与模型输出标签一致
            mapped = raw_value
        # 对纯英文标签做小写归一，提升与常见模型标签匹配概率
        if mapped == raw_value and re.match(r'^[a-z0-9 _-]+$', val_lower):
            mapped = val_lower
        if mapped:
            elem.set('predicted_values', mapped)
            changed = True

    if not changed:
        return label_config
    return ET.tostring(root, encoding='unicode')


def _apply_model_score_threshold(label_config: str, confidence_threshold) -> str:
    """
    将任务配置中的 confidence_threshold(0-100) 映射为
    小模型 label_config 中控制标签的 model_score_threshold(0-1)。
    """
    if not label_config or confidence_threshold is None:
        return label_config

    try:
        threshold_value = float(confidence_threshold)
    except (TypeError, ValueError):
        return label_config

    # 0-100 -> 0-1，超范围做夹紧
    threshold_ratio = max(0.0, min(1.0, threshold_value / 100.0))
    threshold_str = f"{threshold_ratio:.4f}".rstrip('0').rstrip('.')
    if not threshold_str:
        threshold_str = '0'

    control_tags = {
        'RectangleLabels',
        'TextLabels',
        'HyperTextLabels',
        'PolygonLabels',
        'KeyPointLabels',
        'BrushLabels',
        'EllipseLabels',
        'TimeSeriesLabels',
        'AudioRegionLabels',
        'Choices',
        'Rating',
    }

    try:
        root = ET.fromstring(label_config)
    except ET.ParseError:
        return label_config

    changed = False
    for elem in root.iter():
        tag = (elem.tag or '').split('}')[-1]
        if tag not in control_tags:
            continue
        if elem.attrib.get('model_score_threshold') == threshold_str:
            continue
        elem.set('model_score_threshold', threshold_str)
        changed = True

    if not changed:
        return label_config
    return ET.tostring(root, encoding='unicode')


def _to_model_score_threshold(confidence_threshold) -> float | None:
    """
    将 0-100 的置信度阈值转换为 0-1 的 model_score_threshold。
    """
    if confidence_threshold is None:
        return None
    try:
        threshold_value = float(confidence_threshold)
    except (TypeError, ValueError):
        return None
    return max(0.0, min(1.0, threshold_value / 100.0))


def _should_treat_small_model_error_as_empty(status_code, body_text: str) -> bool:
    """
    对可识别的“标签/控制标签不匹配”错误做降级：
    - 视为无可用推理结果（返回空结果），不中断预标注流程。
    """
    if not body_text:
        return False
    text = str(body_text)
    # 仅对「标注界面缺少可匹配控制标签」降级；标签名不匹配应通过动态扩展任务标签解决，不再吞掉错误。
    patterns = [
        'No suitable control tags',
    ]
    if not any(p in text for p in patterns):
        return False
    return status_code in (400, 422, 500)


def _predict_with_small_model(
    api_url: str,
    task,
    project,
    service=None,
    host_url: Optional[str] = None,
    data_root_dir: Optional[str] = None,
    session=None,
) -> list:
    """
    调用小模型服务标准 REST 接口（POST /predict）。
    """
    import requests

    base = (api_url or '').rstrip('/')
    if not base:
        raise ValueError("小模型 API 地址为空")

    def _candidate_predict_urls(url: str):
        if url.endswith('/predict') or url.endswith('/predict/'):
            return [url]

        hinted = _SMALL_MODEL_PREDICT_URL_HINTS.get(url)
        predict = f'{url}/predict'
        predict_slash = f'{url}/predict/'
        if hinted == predict:
            return [predict, predict_slash]
        if hinted == predict_slash:
            return [predict_slash, predict]
        return [predict, predict_slash]

    # 兼容不同 ML Backend 实现：
    # - 既传顶层 label_config（官方接口常用）
    # - 也传 project.label_config（部分内置/定制实现依赖）
    label_config = project.label_config or ''
    label_config = _auto_enrich_label_config(
        label_config=label_config,
        model_type=getattr(service, 'model_type', '') if service is not None else '',
    )
    task_config = project.task_config or {}
    from projects.preannotation_confidence import task_config_applies_confidence_threshold

    apply_confidence_threshold = task_config_applies_confidence_threshold(task_config)
    confidence_threshold = task_config.get('confidence_threshold') if apply_confidence_threshold else None
    model_score_threshold = _to_model_score_threshold(confidence_threshold) if apply_confidence_threshold else None
    if apply_confidence_threshold:
        label_config = _apply_model_score_threshold(
            label_config=label_config,
            confidence_threshold=confidence_threshold,
        )

    normalized_task_data = _normalize_task_data_for_small_model(task.data or {}, label_config)
    normalized_task_data = _ensure_pdf2md_task_data_fields(normalized_task_data, project)
    for key, value in list(normalized_task_data.items()):
        if isinstance(value, str) and _is_media_like_value(value):
            normalized_task_data[key] = _resolve_small_model_media_value(
                value=value,
                host_url=host_url,
                data_root_dir=data_root_dir,
                image_mode=PRE_ANNOTATE_IMAGE_MODE,
            )

    payload = {
        'tasks': [
            {
                'id': task.id,
                'data': normalized_task_data,
            }
        ],
        'label_config': label_config,
        'project': {
            'id': project.id,
            'label_config': label_config,
        },
        'params': {
            'context': {
                'project_id': project.id,
            },
        },
    }
    if apply_confidence_threshold:
        payload['params']['confidence_threshold'] = confidence_threshold
        payload['params']['model_score_threshold'] = model_score_threshold

    last_exc = None
    errors = []
    body = None
    timeout_sec = _get_small_model_timeout_sec(task_config)
    for predict_url in _candidate_predict_urls(base):
        http = session
        created_local_session = False
        if http is None:
            http = requests.Session()
            http.trust_env = False
            created_local_session = True
        try:
            response = http.post(predict_url, json=payload, timeout=timeout_sec)
            response.raise_for_status()
            body = response.json()
            if not base.endswith('/predict') and not base.endswith('/predict/'):
                _SMALL_MODEL_PREDICT_URL_HINTS[base] = predict_url
            break
        except requests.HTTPError as exc:
            last_exc = exc
            status_code = exc.response.status_code if exc.response is not None else 'unknown'
            body_text = ''
            try:
                body_text = (exc.response.text or '')[:300] if exc.response is not None else ''
            except Exception:
                body_text = ''
            if _should_treat_small_model_error_as_empty(status_code, body_text):
                logger.warning(
                    f"[预标注] 小模型推理降级为空结果: project_id={project.id}, task_id={task.id}, "
                    f"url={predict_url}, status={status_code}, detail={body_text[:200]}"
                )
                return []
            errors.append(f'{predict_url} -> HTTP {status_code} {body_text}')
            # 仅在路由不匹配时尝试备用 URL；其它 HTTP 错误直接返回，避免无效重试。
            if status_code not in (404, 405):
                break
            continue
        except requests.Timeout as exc:
            last_exc = exc
            errors.append(
                f'{predict_url} -> timeout after {timeout_sec:.1f}s '
                f'(可通过 task_config.preannotation_small_model_timeout_sec '
                f'或 PRE_ANNOTATE_SMALL_MODEL_TIMEOUT_SEC 调整)'
            )
            break
        except requests.RequestException as exc:
            last_exc = exc
            errors.append(f'{predict_url} -> {exc}')
            break
        finally:
            if created_local_session:
                http.close()

    if body is None:
        detail = '; '.join(errors) if errors else str(last_exc)
        raise RuntimeError(f'小模型 predict 调用失败: {detail}')

    if isinstance(body, dict):
        body = body.get('results', body.get('predictions', []))

    if not isinstance(body, list):
        raise ValueError(f'小模型返回格式不正确: {type(body).__name__}')

    # 标准格式通常是 [{model_version, score, result:[...]}]，这里统一下沉到 result 列表
    normalized = []
    pdf2md_meta = None
    for item in body:
        if isinstance(item, dict) and isinstance(item.get('pdf2md_meta'), dict):
            pdf2md_meta = item.get('pdf2md_meta')
        if isinstance(item, dict) and isinstance(item.get('result'), list):
            normalized.extend(item.get('result') or [])
        elif isinstance(item, dict):
            normalized.append(item)
    if not normalized:
        logger.info(
            f"[预标注] 小模型返回空结果: project_id={project.id}, task_id={task.id}, "
            f"confidence_threshold={task_config.get('confidence_threshold')}, raw_items={len(body)}"
        )
    return {'results': normalized, 'pdf2md_meta': pdf2md_meta}


def _sync_pdf2md_preannotation_task_data(task, project, pdf2md_meta: Optional[dict]) -> None:
    """pdf 转 md 预标注完成后，将 Markdown 与附件路径同步到 task.data。"""
    if not isinstance(pdf2md_meta, dict) or not pdf2md_meta:
        return

    from tasks.models import Task

    data = dict(task.data or {})
    for key in (
        'markdown_data_file',
        'data_file',
        'markdown_attachments',
        'text_info_converted',
        'file_suffix',
        'text_render_type',
    ):
        if key in pdf2md_meta and pdf2md_meta[key] is not None:
            data[key] = pdf2md_meta[key]

    markdown = pdf2md_meta.get('markdown_text') or pdf2md_meta.get('text') or ''
    if markdown:
        try:
            ds_id = data.get('text_info_data_source_id')
            if ds_id:
                from data_sources.models import DataSource
                from projects.text_info_markdown import rewrite_markdown_asset_urls

                data_source = DataSource.objects.filter(id=ds_id).first()
                md_path = (
                    pdf2md_meta.get('markdown_data_file')
                    or pdf2md_meta.get('data_file')
                    or data.get('markdown_data_file')
                    or data.get('data_file')
                    or ''
                )
                if data_source:
                    markdown = rewrite_markdown_asset_urls(markdown, md_path, data_source)
        except Exception as exc:
            logger.warning(
                '[预标注] pdf2md 同步 task.data 时重写 Markdown 资源 URL 失败: task_id=%s, %s',
                task.id,
                exc,
            )
        data['text'] = markdown
        data['markdown_text'] = markdown
        data['data_file_content'] = markdown

    Task.objects.filter(pk=task.pk).update(data=data)
    task.data = data
    logger.info(
        '[预标注] pdf2md 已同步 task.data: task_id=%s, attachments=%s',
        task.id,
        len(data.get('markdown_attachments') or []),
    )


def _resolve_effective_small_model_api_url(
    configured_api_url: str,
    service,
    project,
) -> str:
    """
    已绑定本地模型服务时，优先读取服务表中的最新地址，避免端口变化后继续使用旧地址。
    """
    api_url = (configured_api_url or '').strip()
    if service is None:
        return api_url

    try:
        from model_services.models import ModelService
        latest = ModelService.objects.filter(
            id=service.id,
            organization_id=project.organization_id,
        ).only('api_url').first()
    except Exception as exc:
        logger.warning("[预标注] 获取小模型最新地址失败，回退配置地址: service_id=%s, error=%s", getattr(service, 'id', None), exc)
        return api_url

    latest_api_url = (getattr(latest, 'api_url', '') or '').strip()
    if latest_api_url and latest_api_url != api_url:
        logger.info(
            "[预标注] 小模型 API 地址自动更新: project_id=%s, service_id=%s, from=%s, to=%s",
            project.id,
            getattr(service, 'id', None),
            api_url or '-',
            latest_api_url,
        )
    return latest_api_url or api_url


def _sanitize_prediction_results(
    result: list,
    image_input: Optional[str] = None,
    host_url: Optional[str] = None,
    data_root_dir: Optional[str] = None,
) -> list:
    """
    过滤明显非法的预标注结果，避免前端渲染异常。
    当前重点处理 BrushLabels：
    - 优先支持 points + brushlabels（转换为 maskDataURL）
    - 兼容已有 rle + brushlabels
    """
    if not isinstance(result, list):
        return []

    sanitized: list = []
    for item in result:
        if not isinstance(item, dict):
            continue

        item_type = str(item.get('type') or '').lower()
        if item_type != 'brushlabels':
            sanitized.append(item)
            continue

        value = item.get('value')
        if not isinstance(value, dict):
            logger.warning("[预标注] 过滤非法 brushlabels 结果: value 非对象")
            continue

        labels = value.get('brushlabels')
        if not isinstance(labels, list) or not labels:
            logger.warning("[预标注] 过滤非法 brushlabels 结果: brushlabels 为空")
            continue

        # 新格式：points + brushlabels，由后端转换为 maskDataURL，避免伪 rle 导致前端无法渲染
        points = value.get('points')
        if isinstance(points, list) and points:
            mask_data_url = _build_mask_data_url_from_points(
                points=points,
                image_input=image_input,
                host_url=host_url,
                data_root_dir=data_root_dir,
            )
            if not mask_data_url:
                logger.warning("[预标注] brushlabels points 转 maskDataURL 失败，已丢弃")
                continue
            new_value = {
                'format': 'rle',
                'rle': [],
                'maskDataURL': mask_data_url,
                'brushlabels': labels,
            }
            item['value'] = new_value
            sanitized.append(item)
            continue

        # 兼容旧格式：rle + brushlabels
        fmt = str(value.get('format') or '').lower()
        rle = value.get('rle')
        if fmt != 'rle':
            logger.warning("[预标注] 过滤非法 brushlabels 结果: format 不是 rle")
            continue
        if not isinstance(rle, list) or not rle or not all(isinstance(x, int) for x in rle):
            logger.warning("[预标注] 过滤非法 brushlabels 结果: rle 不是非空整数数组")
            continue

        sanitized.append(item)

    return sanitized


def _restore_prediction_to_original_image_coords(
    result: list,
    image_input: Optional[str],
    host_url: Optional[str],
    data_root_dir: Optional[str],
    inference_image_mode: str = PRE_ANNOTATE_IMAGE_MODE,
) -> list:
    """
    预标注使用 preview 图推理时，将结果尺寸元数据还原到原图。
    对像素坐标结果按比例恢复；百分比坐标仅同步 original_* 元数据。
    """
    if not isinstance(result, list) or not result or not image_input:
        return result

    original_size = _get_image_size(
        image_input=image_input,
        host_url=host_url,
        data_root_dir=data_root_dir,
        image_mode='original',
    )
    inferred_size = _get_image_size(
        image_input=image_input,
        host_url=host_url,
        data_root_dir=data_root_dir,
        image_mode=inference_image_mode,
    )
    if not original_size or not inferred_size:
        return result

    original_width, original_height = original_size
    inferred_width, inferred_height = inferred_size
    if min(original_width, original_height, inferred_width, inferred_height) <= 0:
        return result

    ratio_x = float(original_width) / float(inferred_width)
    ratio_y = float(original_height) / float(inferred_height)

    def _is_percentage_number(value) -> bool:
        if not isinstance(value, (int, float)):
            return False
        return 0.0 <= float(value) <= 100.0

    def _looks_like_percentage_points(points: list) -> bool:
        try:
            for p in points:
                if not isinstance(p, (list, tuple)) or len(p) < 2:
                    return False
                if not _is_percentage_number(p[0]) or not _is_percentage_number(p[1]):
                    return False
            return True
        except Exception:
            return False

    def _scale_value(value, ratio: float):
        try:
            return float(value) * ratio
        except (TypeError, ValueError):
            return value

    for item in result:
        if not isinstance(item, dict):
            continue

        # 统一还原尺寸元数据，确保前端按原图维度解释结果。
        item['original_width'] = int(original_width)
        item['original_height'] = int(original_height)

        value = item.get('value')
        if not isinstance(value, dict):
            continue

        coord_keys = ('x', 'y', 'width', 'height')
        present_keys = [k for k in coord_keys if k in value]
        if present_keys:
            as_percent = all(_is_percentage_number(value.get(k)) for k in present_keys)
            if not as_percent:
                if 'x' in value:
                    value['x'] = _scale_value(value['x'], ratio_x)
                if 'width' in value:
                    value['width'] = _scale_value(value['width'], ratio_x)
                if 'y' in value:
                    value['y'] = _scale_value(value['y'], ratio_y)
                if 'height' in value:
                    value['height'] = _scale_value(value['height'], ratio_y)

        points = value.get('points')
        if isinstance(points, list) and points:
            if not _looks_like_percentage_points(points):
                scaled_points = []
                for p in points:
                    if not isinstance(p, (list, tuple)) or len(p) < 2:
                        scaled_points.append(p)
                        continue
                    scaled = [_scale_value(p[0], ratio_x), _scale_value(p[1], ratio_y)]
                    if len(p) > 2:
                        scaled.extend(list(p[2:]))
                    scaled_points.append(scaled)
                value['points'] = scaled_points

    return result


def _build_mask_data_url_from_points(
    points: list,
    image_input: Optional[str],
    host_url: Optional[str],
    data_root_dir: Optional[str],
) -> Optional[str]:
    """
    将百分比多边形 points 转换为 PNG data URL 掩码。
    """
    if not image_input:
        return None

    size = _get_image_size(image_input=image_input, host_url=host_url, data_root_dir=data_root_dir)
    if not size:
        return None

    width, height = size
    if width <= 0 or height <= 0:
        return None

    polygon = []
    for p in points:
        if not isinstance(p, (list, tuple)) or len(p) < 2:
            return None
        try:
            x = float(p[0])
            y = float(p[1])
        except (TypeError, ValueError):
            return None
        x = min(max(x, 0.0), 100.0)
        y = min(max(y, 0.0), 100.0)
        polygon.append((x * width / 100.0, y * height / 100.0))

    if len(polygon) < 3:
        return None

    try:
        from PIL import Image, ImageDraw
    except Exception:
        logger.warning("[预标注] Pillow 不可用，无法将 brush points 转换为 maskDataURL")
        return None

    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.polygon(polygon, fill=(255, 255, 255, 255))

    buffer = BytesIO()
    image.save(buffer, format='PNG')
    import base64
    b64 = base64.b64encode(buffer.getvalue()).decode('ascii')
    return f"data:image/png;base64,{b64}"


def _get_image_size(
    image_input: str,
    host_url: Optional[str],
    data_root_dir: Optional[str],
    image_mode: str = 'original',
) -> Optional[tuple[int, int]]:
    """
    解析图片尺寸（宽,高）。
    """
    try:
        from pre_annotate.predictor import _resolve_image_to_url
    except Exception:
        try:
            from label_studio.pre_annotate.predictor import _resolve_image_to_url
        except Exception:
            return None
    try:
        from PIL import Image
    except Exception:
        return None

    try:
        resolved = _resolve_image_to_url(
            image_input,
            host_url=host_url,
            data_root_dir=data_root_dir,
            image_mode=image_mode,
        )
    except Exception:
        return None

    try:
        if isinstance(resolved, str) and resolved.startswith("data:image"):
            # data URL: data:image/png;base64,xxxx
            _, b64 = resolved.split(',', 1)
            import base64
            raw = base64.b64decode(b64)
            with Image.open(BytesIO(raw)) as img:
                return int(img.width), int(img.height)

        if isinstance(resolved, str) and (resolved.startswith("http://") or resolved.startswith("https://")):
            try:
                import requests
                resp = requests.get(resolved, timeout=10)
                if resp.ok:
                    with Image.open(BytesIO(resp.content)) as img:
                        return int(img.width), int(img.height)
            except Exception:
                return None
    except Exception:
        return None

    return None


def _get_or_create_pre_annotate_user(actor_name: Optional[str] = None, organization=None):
    """获取或创建预标注系统用户，并确保加入当前组织。"""
    from users.models import User
    from organizations.models import Organization

    display_name = (actor_name or '预标注员').strip()[:64]
    key = hashlib.md5(display_name.encode('utf-8')).hexdigest()[:10]
    pre_annotate_email = f'pre_annotate_{key}@system.local'
    pre_annotate_username = display_name
    expected_first_name = '预标注员'
    expected_last_name = ''

    try:
        user = User.objects.get(email=pre_annotate_email)
        fields_to_update = []
        if user.username != pre_annotate_username:
            user.username = pre_annotate_username
            fields_to_update.append('username')
        # 统一展示名，避免 first_name + last_name 拼接出现空格
        if user.first_name != expected_first_name:
            user.first_name = expected_first_name
            fields_to_update.append('first_name')
        if user.last_name != expected_last_name:
            user.last_name = expected_last_name
            fields_to_update.append('last_name')
        if fields_to_update:
            user.save(update_fields=fields_to_update)
    except User.DoesNotExist:
        user = User.objects.create_user(
            email=pre_annotate_email,
            username=pre_annotate_username,
            first_name=expected_first_name,
            last_name=expected_last_name,
            password=None,  # 系统用户不需要密码
        )
        user.is_active = False  # 禁止登录
        user.save(update_fields=['is_active'])
        logger.info(f"[预标注] 创建系统用户: {pre_annotate_email}, display={pre_annotate_username}")

    # 确保系统用户属于当前项目组织，避免数据列表“标注人”解析为空
    if organization is not None:
        if isinstance(organization, Organization):
            target_org = organization
        else:
            target_org = Organization.objects.filter(id=organization).first()

        if target_org and not target_org.has_user(user):
            target_org.add_user(user)

        if target_org and user.active_organization_id != target_org.id:
            user.active_organization = target_org
            user.save(update_fields=['active_organization'])

    return user


def _get_host_url() -> Optional[str]:
    """
    获取服务器 host_url，用于将 local-storage:// 路径拼接为绝对地址。

    查找顺序：
    1. Django settings.HOSTNAME（来自 HOST 环境变量）
    2. 环境变量 LABEL_STUDIO_HOST / HOST_URL / HOST
    3. 根据 INTERNAL_PORT 拼接 http://localhost:端口
    """
    import os
    from django.conf import settings

    # 1. settings.HOSTNAME
    hostname = getattr(settings, 'HOSTNAME', None)
    if hostname and isinstance(hostname, str) and hostname.strip():
        return hostname.rstrip('/')

    # 2. 环境变量
    for env_key in ('LABEL_STUDIO_HOST', 'HOST_URL', 'HOST'):
        val = os.environ.get(env_key, '').strip()
        if val and (val.startswith('http://') or val.startswith('https://')):
            return val.rstrip('/')

    # 3. 根据 INTERNAL_PORT 拼接本地地址
    internal_port = getattr(settings, 'INTERNAL_PORT', None) or os.environ.get('PORT', '8080')
    host = f"http://localhost:{internal_port}"
    logger.warning(
        f"[预标注] 未配置 HOST 环境变量，使用本地地址 {host}。"
        f"如果大模型为云端 API（如 dashscope），需要配置公网可访问的 HOST 地址。"
    )
    return host


def transition_project_to_annotating(project):
    """将项目从预标注状态切换为标注中状态"""
    from projects.choices import ProjectStatusChoices
    from fsm.state_choices import ProjectStateChoices
    from fsm.state_manager import StateManager

    try:
        # 兜底保护：仅允许从“预标注”切到“标注中”，避免重置后的旧线程回写状态
        try:
            project.refresh_from_db(fields=['project_status', 'organization_id', 'created_by_id'])
        except Exception:
            project.refresh_from_db()
        if project.project_status != ProjectStatusChoices.PRE_ANNOTATING:
            logger.info(
                f"[预标注] 项目 {project.id} 当前状态为 {project.project_status}，"
                f"跳过切换到标注中（可能已被重置/回退）"
            )
            return

        # 更新 project_status 字段
        project.project_status = ProjectStatusChoices.ANNOTATING
        project.save(update_fields=['project_status'])

        # 更新 FSM 状态
        try:
            from fsm.state_models import ProjectState
            from users.models import User

            # 使用系统用户触发状态转换
            system_user = _get_or_create_pre_annotate_user(actor_name='预标注员', organization=project.organization)

            is_fsm_enabled = StateManager._is_fsm_enabled(user=system_user)

            if not is_fsm_enabled:
                ProjectState.objects.create(
                    project=project,
                    state=ProjectStateChoices.ANNOTATING,
                    previous_state=ProjectStateChoices.PRE_ANNOTATING,
                    transition_name='pre_annotate_completed',
                    triggered_by=system_user,
                    context_data={},
                    reason='预标注完成，进入标注状态',
                    organization_id=project.organization_id,
                    created_by_id=project.created_by_id,
                )
            else:
                StateManager.transition_state(
                    entity=project,
                    new_state=ProjectStateChoices.ANNOTATING,
                    transition_name='pre_annotate_completed',
                    user=system_user,
                    organization_id=project.organization_id,
                    reason='预标注完成，进入标注状态',
                    force_state_record=True,
                )

            # 清除缓存
            from fsm.state_manager import get_fsm_cache
            cache_key = StateManager.get_cache_key(project)
            fsm_cache = get_fsm_cache()
            fsm_cache.delete(cache_key)

        except Exception as e:
            logger.error(f"[预标注] 项目 {project.id} FSM 状态转换失败: {e}", exc_info=True)

        logger.info(f"[预标注] 项目 {project.id} 状态已切换为标注中")

        try:
            from model_services.lifecycle import maybe_auto_stop_after_preannotate

            maybe_auto_stop_after_preannotate(project)
        except Exception as exc:
            logger.warning('[预标注] 自动停服检查失败: project_id=%s, error=%s', project.id, exc)

    except Exception as e:
        logger.error(f"[预标注] 项目 {project.id} 切换标注中状态失败: {e}", exc_info=True)
