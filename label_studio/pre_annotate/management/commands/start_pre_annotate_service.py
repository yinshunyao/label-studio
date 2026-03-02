"""
Django 管理命令：启动预标注服务

用法：
    python manage.py start_pre_annotate_service
    
该命令启动预标注服务进程，该进程独立于 Django Web 服务运行。
"""

from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = '启动预标注服务（独立进程，轮询处理预标注任务）'

    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS('正在启动预标注服务...'))
        
        from pre_annotate.service import start_service
        start_service()
        
        self.stdout.write(self.style.SUCCESS('预标注服务已停止'))
