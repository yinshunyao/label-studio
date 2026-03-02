import logging
import os
import sys

from django.apps import AppConfig


logger = logging.getLogger(__name__)


class PreAnnotateConfig(AppConfig):
    default_auto_field = 'django.db.models.AutoField'
    name = 'pre_annotate'
    verbose_name = '预标注服务'

    def ready(self):
        """
        在 Django Web 进程启动时兜底拉起预标注服务。
        说明：
        - 避免在 migrate/shell/test 等管理命令中误启动
        - runserver 自动重载场景仅在子进程（RUN_MAIN=true）启动
        """
        argv = sys.argv or []
        command = argv[1] if len(argv) > 1 else ''

        skip_commands = {
            'migrate',
            'makemigrations',
            'collectstatic',
            'shell',
            'dbshell',
            'test',
            'check',
            'showmigrations',
            'createsuperuser',
            'loaddata',
            'dumpdata',
            'start_pre_annotate_service',
        }
        if command in skip_commands:
            return

        # runserver 自动重载：父进程不启动，避免重复
        if command == 'runserver' and os.environ.get('RUN_MAIN') != 'true':
            return

        try:
            from pre_annotate.startup import start_pre_annotate_service

            logger.info('[预标注启动] App ready 触发服务启动检查')
            start_pre_annotate_service()
        except Exception as exc:
            logger.warning('[预标注启动] App ready 启动失败: %s', exc, exc_info=True)
