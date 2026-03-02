from rest_framework import serializers

from data_sources.models import DataSource
from .models import ModelService
from pathlib import Path

MODEL_FILE_SUFFIX_WHITELIST = {
    'yolo': ['.pt'],
    'detectron2': ['.pth'],
    'mmdetection-3': ['.pth'],
    'huggingface': ['.zip', '.tar', '.tar.gz', '.bin', '.safetensors'],
    'huggingface_ner': ['.zip', '.tar', '.tar.gz', '.bin', '.safetensors'],
    'huggingface_llm': ['.zip', '.tar', '.tar.gz', '.bin', '.safetensors'],
    'spacy': ['.zip', '.tar.gz'],
    'stanfordnlp': ['.zip', '.jar', '.model'],
    'opencv': ['.onnx', '.xml', '.bin'],
    'pytorch': ['.pt', '.pth'],
    'tensorflow': ['.pb', '.h5', '.keras'],
    'custom': ['.zip', '.pt', '.pth', '.onnx', '.pb', '.h5'],
}

DATA_SOURCE_DATA_TYPES = [value for value, _label in DataSource.DataCategory.choices]

MODEL_TYPE_ALLOWED_DATA_TYPES = {
    'huggingface': ['image', 'text', 'audio', 'video'],
    'huggingface_ner': ['text'],
    'huggingface_llm': ['text'],
    'yolo': ['image', 'video'],
    'detectron2': ['image'],
    'mmdetection-3': ['image'],
    'spacy': ['text'],
    'stanfordnlp': ['text'],
    'opencv': ['image', 'video'],
    'pytorch': DATA_SOURCE_DATA_TYPES,
    'tensorflow': DATA_SOURCE_DATA_TYPES,
    'custom': DATA_SOURCE_DATA_TYPES,
}

GENERIC_SUFFIX_WHITELIST = ['.zip', '.pt', '.pth', '.onnx', '.pb', '.h5', '.bin', '.ckpt', '.safetensors', '.tar', '.tar.gz']

MODEL_TYPE_INFERENCE_TASKS = {
    'yolo': ['object_detection', 'image_segmentation', 'keypoint_detection', 'image_classification', 'video_tracking'],
    'mmdetection-3': ['object_detection', 'instance_segmentation'],
    'detectron2': ['object_detection', 'instance_segmentation'],
    'huggingface': ['text_classification', 'ner', 'text_generation', 'image_classification'],
    'huggingface_ner': ['ner'],
    'huggingface_llm': ['text_generation'],
    'spacy': ['ner', 'text_classification'],
    'stanfordnlp': ['ner'],
    'opencv': ['object_detection', 'image_classification'],
    'pytorch': ['object_detection', 'image_classification', 'keypoint_detection', 'instance_segmentation', 'custom'],
    'tensorflow': ['object_detection', 'image_classification', 'keypoint_detection', 'instance_segmentation', 'custom'],
    'custom': ['custom'],
}

MODEL_TYPE_DEFAULT_MODEL_NAME = {
    'yolo': 'yolov8n',
    'mmdetection-3': 'mmdetection_default',
    'detectron2': 'detectron2_default',
    'huggingface': 'hf_default',
    'huggingface_ner': 'hf_ner_default',
    'huggingface_llm': 'hf_llm_default',
    'spacy': 'spacy_default',
    'stanfordnlp': 'stanfordnlp_default',
    'opencv': 'opencv_default',
    'pytorch': 'pytorch_default',
    'tensorflow': 'tensorflow_default',
    'custom': 'custom_default',
}


def discover_builtin_model_types():
    current = Path(__file__).resolve()
    examples_dir = current.parent.parent / 'ml_backend' / 'label_studio_ml' / 'examples'
    if not examples_dir.exists():
        return set()
    result = set()
    for child in examples_dir.iterdir():
        if child.is_dir() and (child / 'model.py').exists() and (child / '_wsgi.py').exists():
            result.add(child.name)
    return result


class ModelServiceSerializer(serializers.ModelSerializer):
    remove_model_file = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = ModelService
        fields = [
            'id',
            'name',
            'model_type',
            'model_name',
            'inference_task',
            'data_types',
            'model_file',
            'remove_model_file',
            'service_dir',
            'api_url',
            'service_status',
            'process_pid',
            'process_port',
            'last_error',
            'last_started_at',
            'created_at',
            'updated_at',
        ]
        read_only_fields = [
            'id',
            'service_dir',
            'service_status',
            'process_pid',
            'process_port',
            'last_error',
            'last_started_at',
            'created_at',
            'updated_at',
        ]

    def validate_model_type(self, value):
        model_type = (value or '').strip().lower()
        builtin_types = discover_builtin_model_types()
        if model_type not in builtin_types and model_type not in MODEL_TYPE_ALLOWED_DATA_TYPES:
            raise serializers.ValidationError(f'模型类型不支持: {value}')
        return model_type

    def validate_data_types(self, value):
        if isinstance(value, str):
            text = value.strip()
            if text.startswith('['):
                try:
                    import json
                    value = json.loads(text)
                except Exception:
                    value = []
            else:
                value = [v.strip() for v in text.split(',') if v.strip()]
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError('data_types 必须是数组')
        normalized = []
        for item in value:
            if not isinstance(item, str) or not item.strip():
                continue
            val = item.strip().lower()
            if val not in DATA_SOURCE_DATA_TYPES:
                raise serializers.ValidationError(f'不支持的数据类型: {val}')
            normalized.append(val)
        return sorted(set(normalized))

    def validate(self, attrs):
        attrs = super().validate(attrs)

        model_type = attrs.get('model_type')
        if not model_type and self.instance is not None:
            model_type = self.instance.model_type
        model_type = (model_type or '').strip().lower()

        model_file = attrs.get('model_file')
        remove_model_file = bool(attrs.get('remove_model_file', False))
        if model_file is None and self.instance is not None:
            model_file = None if remove_model_file else getattr(self.instance, 'model_file', None)

        if model_file and model_type:
            filename = (getattr(model_file, 'name', '') or '').lower()
            allowed_suffixes = MODEL_FILE_SUFFIX_WHITELIST.get(model_type, GENERIC_SUFFIX_WHITELIST)
            if allowed_suffixes and not any(filename.endswith(suffix) for suffix in allowed_suffixes):
                allowed_text = ', '.join(allowed_suffixes)
                raise serializers.ValidationError(
                    {'model_file': f'{model_type} 仅支持以下后缀: {allowed_text}'}
                )

        data_types = attrs.get('data_types')
        if data_types is None and self.instance is not None:
            data_types = self.instance.data_types
        data_types = data_types or []
        if not data_types:
            raise serializers.ValidationError({'data_types': '请至少选择一个数据类型'})

        allowed_types = MODEL_TYPE_ALLOWED_DATA_TYPES.get(model_type, DATA_SOURCE_DATA_TYPES)
        invalid_types = [item for item in data_types if item not in allowed_types]
        if invalid_types:
            allowed_text = ', '.join(allowed_types)
            invalid_text = ', '.join(invalid_types)
            raise serializers.ValidationError(
                {'data_types': f'{model_type} 不支持数据类型: {invalid_text}，可选范围: {allowed_text}'}
            )

        inference_task = attrs.get('inference_task')
        if inference_task is None and self.instance is not None:
            inference_task = getattr(self.instance, 'inference_task', None)
        inference_task = (inference_task or '').strip().lower()
        if not inference_task:
            default_tasks = MODEL_TYPE_INFERENCE_TASKS.get(model_type, ['custom'])
            inference_task = default_tasks[0]
        supported_tasks = MODEL_TYPE_INFERENCE_TASKS.get(model_type, ['custom'])
        if inference_task not in supported_tasks:
            raise serializers.ValidationError(
                {'inference_task': f'{model_type} 不支持推理任务: {inference_task}，可选范围: {", ".join(supported_tasks)}'}
            )
        attrs['inference_task'] = inference_task

        model_name = attrs.get('model_name')
        if model_name is None and self.instance is not None:
            model_name = getattr(self.instance, 'model_name', None)
        model_name = (model_name or '').strip()
        if not model_name:
            model_name = MODEL_TYPE_DEFAULT_MODEL_NAME.get(model_type, 'default')
        attrs['model_name'] = model_name

        if model_type == 'yolo':
            selected_model_name = model_name.lower()
            effective_model_file = model_file
            if self.instance is not None and not effective_model_file and not remove_model_file:
                effective_model_file = getattr(self.instance, 'model_file', None)
            if selected_model_name == 'custom' and not effective_model_file:
                raise serializers.ValidationError({'model_file': 'YOLO 选择自定义模型时，必须上传模型文件'})

        return attrs

    def create(self, validated_data):
        validated_data.pop('remove_model_file', None)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        remove_model_file = bool(validated_data.pop('remove_model_file', False))
        new_model_file = validated_data.get('model_file')
        old_model_file = instance.model_file if instance.model_file else None

        instance = super().update(instance, validated_data)

        if remove_model_file and not new_model_file:
            if instance.model_file:
                instance.model_file.delete(save=False)
            instance.model_file = None
            instance.save(update_fields=['model_file', 'updated_at'])
        elif new_model_file and old_model_file and old_model_file.name != instance.model_file.name:
            old_model_file.delete(save=False)

        return instance
