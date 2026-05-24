import os
from pathlib import Path

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _


class ModelServiceStatus(models.TextChoices):
    STOPPED = 'stopped', _('Stopped')
    STARTING = 'starting', _('Starting')
    RUNNING = 'running', _('Running')
    ERROR = 'error', _('Error')


class ModelService(models.Model):
    name = models.CharField(_('name'), max_length=255)
    model_type = models.CharField(_('model_type'), max_length=64)
    # 具体模型名称，如 yolo8n / yolov8n / custom-v1
    model_name = models.CharField(_('model_name'), max_length=128, null=True, blank=True)
    # 推理任务类型，需与标注模板类型对齐（如 object_detection / keypoint）
    inference_task = models.CharField(_('inference_task'), max_length=64, null=True, blank=True)
    data_types = models.JSONField(_('data_types'), default=list, blank=True)

    model_file = models.FileField(_('model_file'), upload_to='model_services/', null=True, blank=True)
    service_dir = models.TextField(_('service_dir'), null=True, blank=True)
    api_url = models.TextField(_('api_url'), null=True, blank=True)

    service_status = models.CharField(
        _('service_status'),
        max_length=16,
        choices=ModelServiceStatus.choices,
        default=ModelServiceStatus.STOPPED,
    )
    process_pid = models.IntegerField(_('process_pid'), null=True, blank=True)
    process_port = models.IntegerField(_('process_port'), null=True, blank=True)
    last_error = models.TextField(_('last_error'), null=True, blank=True)
    last_started_at = models.DateTimeField(_('last_started_at'), null=True, blank=True)
    startup_phase = models.CharField(_('startup_phase'), max_length=32, blank=True, default='')
    startup_message = models.TextField(_('startup_message'), null=True, blank=True)

    source_project = models.ForeignKey(
        'projects.Project',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='task_created_model_services',
    )
    is_shared = models.BooleanField(_('is_shared'), default=False)
    auto_stop_enabled = models.BooleanField(_('auto_stop_enabled'), default=False)
    runtime_env = models.JSONField(_('runtime_env'), default=dict, blank=True)
    runtime_mode = models.CharField(
        _('runtime_mode'),
        max_length=16,
        choices=[('local', 'local'), ('docker', 'docker')],
        default='local',
    )
    docker_container_id = models.CharField(
        _('docker_container_id'),
        max_length=128,
        null=True,
        blank=True,
    )
    docker_compose_project = models.CharField(
        _('docker_compose_project'),
        max_length=128,
        null=True,
        blank=True,
    )

    organization = models.ForeignKey(
        'organizations.Organization',
        on_delete=models.CASCADE,
        related_name='model_services',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_model_services',
    )
    created_at = models.DateTimeField(_('created_at'), auto_now_add=True)
    updated_at = models.DateTimeField(_('updated_at'), auto_now=True)

    class Meta:
        ordering = ['-updated_at', '-id']
        indexes = [
            models.Index(fields=['organization', 'is_shared', 'service_status'], name='ms_org_shared_status_idx'),
        ]

    def __str__(self):
        return f'{self.name} ({self.service_status})'

    @property
    def supports_image(self):
        values = set((self.data_types or []))
        return 'image' in values

    def is_process_alive(self):
        mode = (self.runtime_mode or 'local').strip().lower()
        if mode == 'docker':
            from .docker_runtime import is_docker_service_running

            return is_docker_service_running(self)
        if not self.process_pid:
            return False
        try:
            os.kill(int(self.process_pid), 0)
            return True
        except OSError:
            return False

    def refresh_runtime_status(self):
        from .runtime_reconcile import reconcile_service_runtime_state

        if self.service_status not in {
            ModelServiceStatus.RUNNING,
            ModelServiceStatus.STARTING,
        }:
            return
        reconcile_service_runtime_state(self)

    def mark_starting(self, pid: int, port: int, api_url: str, message: str = ''):
        self.process_pid = pid
        self.process_port = port
        self.api_url = api_url
        self.service_status = ModelServiceStatus.STARTING
        self.last_error = message or None
        self.last_started_at = timezone.now()
        self.save(
            update_fields=[
                'process_pid',
                'process_port',
                'api_url',
                'service_status',
                'last_error',
                'last_started_at',
                'updated_at',
            ]
        )

    def mark_running(self, pid: int, port: int, api_url: str):
        self.process_pid = pid
        self.process_port = port
        self.api_url = api_url
        self.service_status = ModelServiceStatus.RUNNING
        self.last_error = None
        self.last_started_at = timezone.now()
        self.save(
            update_fields=[
                'process_pid',
                'process_port',
                'api_url',
                'service_status',
                'last_error',
                'last_started_at',
                'updated_at',
            ]
        )

    def mark_stopped(self):
        self.process_pid = None
        self.service_status = ModelServiceStatus.STOPPED
        self.startup_phase = ''
        self.startup_message = None
        self.save(
            update_fields=['process_pid', 'service_status', 'startup_phase', 'startup_message', 'updated_at']
        )

    def mark_error(self, message: str):
        self.service_status = ModelServiceStatus.ERROR
        self.last_error = message
        self.startup_phase = 'failed'
        self.startup_message = message
        self.save(
            update_fields=['service_status', 'last_error', 'startup_phase', 'startup_message', 'updated_at']
        )

    def get_runtime_dir(self) -> Path:
        runtime_root = Path(getattr(settings, 'MODEL_SERVICES_RUNTIME_ROOT', Path(settings.MEDIA_ROOT) / 'model_services_runtime'))
        base = runtime_root / str(self.id)
        base.mkdir(parents=True, exist_ok=True)
        return base
