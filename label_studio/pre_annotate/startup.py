"""
预标注服务启动集成

在 Django Web 服务器启动时，以另外的进程方式启动预标注服务。
该模块提供了启动和管理预标注服务进程的函数。
"""

import atexit
import logging
import multiprocessing
import os
import sys
import signal
import threading
from typing import Optional

logger = logging.getLogger(__name__)

# 预标注服务进程引用
_service_process: Optional[multiprocessing.Process] = None
_service_thread: Optional[threading.Thread] = None
_service_mode: Optional[str] = None  # process | thread
_startup_lock = threading.Lock()
_atexit_registered = False


def _run_service_process():
    """在子进程中运行预标注服务"""
    # 子进程需要重新设置 Django 环境
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings.label_studio')
    
    import django
    from django.apps import apps
    if not apps.ready:
        django.setup()
    
    from pre_annotate.service import start_service
    start_service()


def _run_service_thread():
    """在线程中运行预标注服务（daemon 父进程回退方案）"""
    from pre_annotate.service import start_service
    start_service()


def _is_service_alive() -> bool:
    if _service_process is not None and _service_process.is_alive():
        return True
    if _service_thread is not None and _service_thread.is_alive():
        return True
    return False


def start_pre_annotate_service():
    """
    启动预标注服务进程。
    
    在 Django Web 服务器启动时调用，以独立进程方式启动预标注服务。
    如果服务已在运行则跳过。
    """
    global _service_process, _service_thread, _service_mode, _atexit_registered

    with _startup_lock:
        # 检查是否已有运行中的服务
        if _is_service_alive():
            logger.info("[预标注启动] 服务已在运行，跳过启动")
            return

        # 检查环境变量是否禁用预标注服务
        if os.environ.get('DISABLE_PRE_ANNOTATE_SERVICE', '').lower() in ('1', 'true', 'yes'):
            logger.info("[预标注启动] 预标注服务已通过环境变量禁用")
            return

        try:
            current_proc = multiprocessing.current_process()
            if current_proc.daemon:
                # daemon 父进程不能再拉起子进程，回退线程模式
                _service_thread = threading.Thread(
                    target=_run_service_thread,
                    name='pre_annotate_service_thread',
                    daemon=True,
                )
                _service_thread.start()
                _service_mode = 'thread'
                logger.warning(
                    "[预标注启动] 当前进程为 daemon，回退线程模式启动预标注服务: pid=%s, thread=%s",
                    os.getpid(),
                    _service_thread.name,
                )
            else:
                # Linux 下默认 fork 可能复制到 Django apps.populate() 中间态，
                # 子进程再次 django.setup() 会触发 "populate() isn't reentrant"。
                # 统一使用 spawn 以获得干净子解释器。
                mp_ctx = multiprocessing.get_context('spawn')
                _service_process = mp_ctx.Process(
                    target=_run_service_process,
                    name='pre_annotate_service',
                    daemon=True,
                )
                _service_process.start()
                _service_mode = 'process'
                logger.info(f"[预标注启动] 服务进程已启动，PID: {_service_process.pid}")

            # 注册退出清理（仅注册一次）
            if not _atexit_registered:
                atexit.register(_cleanup_service)
                _atexit_registered = True

        except Exception as e:
            logger.error(f"[预标注启动] 启动服务失败: {e}", exc_info=True)


def stop_pre_annotate_service():
    """停止预标注服务进程"""
    global _service_process, _service_thread, _service_mode

    with _startup_lock:
        try:
            from pre_annotate.service import stop_service
            stop_service()
        except Exception:
            # 退出阶段兜底，不阻塞主流程
            pass

        if _service_mode == 'process' and _service_process is not None:
            if _service_process.is_alive():
                logger.info("[预标注启动] 正在停止服务进程...")
                _service_process.terminate()
                _service_process.join(timeout=10)

                if _service_process.is_alive():
                    logger.warning("[预标注启动] 服务进程未响应 terminate，强制 kill")
                    _service_process.kill()
                    _service_process.join(timeout=5)
            _service_process = None
            logger.info("[预标注启动] 服务进程已停止")

        if _service_mode == 'thread' and _service_thread is not None:
            if _service_thread.is_alive():
                logger.info("[预标注启动] 正在停止服务线程...")
                _service_thread.join(timeout=10)
                if _service_thread.is_alive():
                    logger.warning("[预标注启动] 服务线程在超时后仍未退出")
            _service_thread = None
            logger.info("[预标注启动] 服务线程已停止")

        _service_mode = None


def _cleanup_service():
    """退出时清理"""
    try:
        stop_pre_annotate_service()
    except Exception:
        pass


def is_service_running() -> bool:
    """检查预标注服务是否在运行"""
    return _is_service_alive()


def is_subprocess_service_running() -> bool:
    """预标注是否由独立子进程负责（Web 进程不应再启动 worker 线程）。"""
    return _service_mode == 'process' and _service_process is not None and _service_process.is_alive()


def get_service_mode() -> Optional[str]:
    return _service_mode
