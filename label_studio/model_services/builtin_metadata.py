"""
内置 ML 示例（ml_backend/examples/*）的推理任务、具体模型名与 discover API 元数据。
"""

from __future__ import annotations

# 显式覆盖：优先于目录名启发式
BUILTIN_TYPE_METADATA = {
    'bert_classifier': {
        'inference_tasks': ['text_classification'],
        'default_model_name': 'bert-base-multilingual-cased',
        'data_types': ['text'],
        'model_options_by_task': {
            'text_classification': [
                'bert-base-multilingual-cased',
                'bert-base-chinese',
                'bert-base-uncased',
                'distilbert-base-uncased',
                'custom',
            ],
        },
        'env_schema': [
            {'key': 'BASELINE_MODEL_NAME', 'label': '基座模型', 'placeholder': 'bert-base-multilingual-cased'},
        ],
        'model_name_hint': 'Hugging Face 预训练模型名；微调权重请上传到模型文件目录',
        'model_name_allow_custom_input': True,
    },
    'sklearn_text_classifier': {
        'inference_tasks': ['text_classification'],
        'default_model_name': 'sklearn_default',
        'data_types': ['text'],
        'model_options_by_task': {'text_classification': ['sklearn_default', 'custom']},
        'model_name_allow_custom_input': True,
    },
    'huggingface_ner': {
        'inference_tasks': ['ner'],
        'default_model_name': 'dslim/bert-base-NER',
        'data_types': ['text'],
        'model_options_by_task': {
            'ner': ['dslim/bert-base-NER', 'dbmdz/bert-large-cased-finetuned-conll03-english', 'custom'],
        },
        'model_name_allow_custom_input': True,
    },
    'huggingface_llm': {
        'inference_tasks': ['text_generation'],
        'default_model_name': 'hf_llm_default',
        'data_types': ['text'],
        'model_options_by_task': {'text_generation': ['hf_llm_default', 'custom']},
        'model_name_allow_custom_input': True,
    },
    'easyocr': {
        'inference_tasks': ['object_detection', 'custom'],
        'default_model_name': 'easyocr_default',
        'data_types': ['image'],
        'model_options_by_task': {
            'object_detection': ['easyocr_default', 'custom'],
            'custom': ['easyocr_default', 'custom'],
        },
        'model_name_allow_custom_input': True,
    },
    'gliner': {
        'inference_tasks': ['ner'],
        'default_model_name': 'urchade/gliner_medium-v2.1',
        'data_types': ['text'],
        'model_options_by_task': {
            'ner': ['urchade/gliner_medium-v2.1', 'urchade/gliner_small', 'custom'],
        },
        'model_name_allow_custom_input': True,
    },
    'flair': {
        'inference_tasks': ['ner'],
        'default_model_name': 'flair/ner-english',
        'data_types': ['text'],
        'model_options_by_task': {'ner': ['flair/ner-english', 'flair/ner-german', 'custom']},
        'model_name_allow_custom_input': True,
    },
    'nemo_asr': {
        'inference_tasks': ['custom'],
        'default_model_name': 'nemo_asr_default',
        'data_types': ['audio'],
        'model_options_by_task': {'custom': ['nemo_asr_default', 'custom']},
        'model_name_allow_custom_input': True,
    },
    'deepgram': {
        'inference_tasks': ['custom'],
        'default_model_name': 'deepgram_default',
        'data_types': ['audio'],
        'model_options_by_task': {'custom': ['deepgram_default', 'custom']},
        'model_name_allow_custom_input': True,
    },
    'segment_anything_model': {
        'inference_tasks': ['image_segmentation', 'instance_segmentation'],
        'default_model_name': 'sam-vit-h',
        'data_types': ['image'],
        'model_options_by_task': {
            'image_segmentation': ['sam-vit-h', 'sam-vit-l', 'sam-vit-b', 'custom'],
            'instance_segmentation': ['sam-vit-h', 'sam-vit-l', 'sam-vit-b', 'custom'],
        },
        'model_name_allow_custom_input': True,
    },
    'segment_anything_2_image': {
        'inference_tasks': ['image_segmentation', 'instance_segmentation'],
        'default_model_name': 'sam2-hiera-large',
        'data_types': ['image'],
        'model_options_by_task': {
            'image_segmentation': ['sam2-hiera-large', 'sam2-hiera-base-plus', 'sam2-hiera-small', 'custom'],
            'instance_segmentation': ['sam2-hiera-large', 'sam2-hiera-base-plus', 'sam2-hiera-small', 'custom'],
        },
        'model_name_allow_custom_input': True,
    },
    'segment_anything_2_video': {
        'inference_tasks': ['video_tracking', 'instance_segmentation'],
        'default_model_name': 'sam2-hiera-large',
        'data_types': ['video'],
        'model_options_by_task': {
            'video_tracking': ['sam2-hiera-large', 'custom'],
            'instance_segmentation': ['sam2-hiera-large', 'custom'],
        },
        'model_name_allow_custom_input': True,
    },
    'timeseries_segmenter': {
        'inference_tasks': ['custom'],
        'default_model_name': 'timeseries_default',
        'data_types': ['table'],
        'model_options_by_task': {'custom': ['timeseries_default', 'custom']},
        'model_name_allow_custom_input': True,
    },
    'langchain_search_agent': {
        'inference_tasks': ['text_generation'],
        'default_model_name': 'langchain_default',
        'data_types': ['text'],
        'model_options_by_task': {'text_generation': ['langchain_default', 'custom']},
        'model_name_allow_custom_input': True,
    },
    'llm_interactive': {
        'inference_tasks': ['text_generation'],
        'default_model_name': 'llm_interactive_default',
        'data_types': ['text'],
        'model_options_by_task': {'text_generation': ['llm_interactive_default', 'custom']},
        'model_name_allow_custom_input': True,
    },
    'watsonx_llm': {
        'inference_tasks': ['text_generation'],
        'default_model_name': 'watsonx_default',
        'data_types': ['text'],
        'model_options_by_task': {'text_generation': ['watsonx_default', 'custom']},
        'model_name_allow_custom_input': True,
    },
    'interactive_substring_matching': {
        'inference_tasks': ['ner', 'custom'],
        'default_model_name': 'substring_default',
        'data_types': ['text'],
        'model_options_by_task': {
            'ner': ['substring_default', 'custom'],
            'custom': ['substring_default', 'custom'],
        },
        'model_name_allow_custom_input': True,
    },
    'pdf2md_opendataloader': {
        'inference_tasks': ['pdf_to_markdown'],
        'default_model_name': 'opendataloader_pdf',
        'data_types': ['text'],
        'model_options_by_task': {'pdf_to_markdown': ['opendataloader_pdf', 'custom']},
        'model_name_allow_custom_input': False,
        'model_name_hint': 'PDF 转 Markdown（opendataloader-pdf），预标注阶段转换并写入标注结果',
    },
}


def _guess_inference_tasks(model_type: str) -> list[str]:
    lower = (model_type or '').strip().lower()
    if not lower:
        return ['custom']
    if 'classifier' in lower or 'classification' in lower:
        return ['text_classification']
    if 'ner' in lower or lower in {'gliner', 'flair'}:
        return ['ner']
    if 'llm' in lower or 'langchain' in lower or 'watsonx' in lower:
        return ['text_generation']
    if 'segment' in lower or lower.startswith('sam'):
        return ['image_segmentation', 'instance_segmentation']
    if 'ocr' in lower:
        return ['object_detection', 'custom']
    if 'asr' in lower or 'deepgram' in lower or 'nemo' in lower:
        return ['custom']
    if 'timeseries' in lower:
        return ['custom']
    if 'yolo' in lower or 'detect' in lower:
        return ['object_detection']
    if 'pdf2md' in lower or lower.endswith('_opendataloader'):
        return ['pdf_to_markdown']
    return ['custom']


def get_builtin_type_metadata(model_type: str, *, fallback_tasks: list[str] | None = None) -> dict:
    """
    返回 discover API / 校验用的元数据 dict。
    """
    model_type = (model_type or '').strip()
    if model_type in BUILTIN_TYPE_METADATA:
        meta = dict(BUILTIN_TYPE_METADATA[model_type])
    else:
        tasks = fallback_tasks or _guess_inference_tasks(model_type)
        default_name = f'{model_type}_default' if model_type else 'default'
        meta = {
            'inference_tasks': tasks,
            'default_model_name': default_name,
            'data_types': None,
            'model_options_by_task': {task: [default_name, 'custom'] for task in tasks},
            'model_name_allow_custom_input': True,
        }
    meta.setdefault('model_name_allow_custom_input', True)
    return meta


def get_inference_tasks_for_type(model_type: str, fallback_tasks: list[str] | None = None) -> list[str]:
    return list(get_builtin_type_metadata(model_type, fallback_tasks=fallback_tasks).get('inference_tasks') or ['custom'])


def get_default_model_name_for_type(model_type: str, inference_task: str, fallback_tasks: list[str] | None = None) -> str:
    meta = get_builtin_type_metadata(model_type, fallback_tasks=fallback_tasks)
    by_task = meta.get('model_options_by_task') or {}
    task = (inference_task or '').strip().lower()
    models = by_task.get(task) or by_task.get(meta['inference_tasks'][0]) or []
    for name in models:
        if name and name != 'custom':
            return name
    return meta.get('default_model_name') or 'default'
