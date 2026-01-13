"""This file and its contents are licensed under the Apache License 2.0. Please see the included NOTICE for copyright information and LICENSE for a copy of the license.

任务中心API - 支持不同角色查看任务列表
"""
from django.db import transaction
from django.db.models import Q
from django_filters.rest_framework import CharFilter, DjangoFilterBackend, FilterSet
from drf_spectacular.utils import extend_schema, OpenApiResponse
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

import logging
import xml.etree.ElementTree as ET
from xml.dom import minidom

from core.permissions import all_permissions, ViewClassPermission
from core.utils.common import get_attr_or_item
from core.utils.io import find_dir, read_yaml
from projects.api import ProjectListPagination, read_templates_and_groups
from projects.models import Project, ProjectMember
from projects.serializers import ProjectSerializer, TaskConfigSerializer
from users.models import User

logger = logging.getLogger(__name__)


def get_task_type_display(task_type):
    """
    将任务类型（template_category）从英文转换为中文显示
    
    Args:
        task_type: 任务类型（英文），如 "Computer Vision", "Natural Language Processing" 等
    
    Returns:
        str: 中文显示名称，如果找不到映射则返回原值
    """
    task_type_mapping = {
        'Computer Vision': '计算机视觉',
        'Natural Language Processing': '自然语言处理',
        'Conversational AI': '对话式人工智能',
        'Audio/Speech Processing': '音频/语音处理',
        'Videos': '视频',
        'Structured Data Parsing': '结构化数据解析',
        'Ranking & Scoring': '排名评分',
        'Time Series Analysis': '时间序列分析',
        'Generative AI': '生成式人工智能',
        'Custom Template': '自定义模板',
        # 兼容可能的其他值
        'Chat': '对话式人工智能',
        '标注任务': '标注任务',  # 如果已经是中文，直接返回
    }
    
    # 如果已经是中文，直接返回
    if task_type in task_type_mapping.values():
        return task_type
    
    # 返回映射后的中文，如果找不到映射则返回原值
    return task_type_mapping.get(task_type, task_type or '标注任务')


def get_template_config_by_id(template_id):
    """
    根据模板ID获取模板配置XML
    
    Args:
        template_id: 模板ID（通常是模板的title）
    
    Returns:
        str: 模板的XML配置，如果找不到则返回None
    """
    try:
        templates_data = read_templates_and_groups()
        templates = templates_data.get('templates', [])
        
        for template in templates:
            if template.get('title') == template_id or template.get('name') == template_id:
                return template.get('config', '')
        
        logger.warning(f"Template {template_id} not found")
        return None
    except Exception as e:
        logger.error(f"Error getting template config: {e}")
        return None


def merge_labels_into_config(config_xml, labels):
    """
    将标签列表合并到XML配置中
    注意：此函数会替换所有现有标签，只保留传入的标签列表中的标签
    
    Args:
        config_xml: 模板的XML配置字符串
        labels: 标签列表，格式：[{"value": "标签名", "background": "#颜色"}, ...]
    
    Returns:
        str: 合并后的XML配置字符串
    """
    if not config_xml or not labels:
        return config_xml
    
    try:
        # 解析XML
        root = ET.fromstring(config_xml)
        
        # 找到所有可能包含Label的控制标签
        # 常见的控制标签：RectangleLabels, TextLabels, HyperTextLabels, Choices, etc.
        label_control_tags = [
            'RectangleLabels', 'TextLabels', 'HyperTextLabels', 
            'PolygonLabels', 'KeyPointLabels', 'BrushLabels',
            'EllipseLabels', 'TimeSeriesLabels', 'AudioRegionLabels',
            'Choices', 'Rating'
        ]
        
        # 找到第一个包含Label的控制标签
        control_tag = None
        for tag_name in label_control_tags:
            control_tag = root.find(f".//{tag_name}")
            if control_tag is not None:
                break
        
        if control_tag is None:
            logger.warning("No control tag found in template config")
            return config_xml
        
        # 确定标签元素名称
        label_element_name = 'Label'
        if control_tag.tag == 'Choices':
            label_element_name = 'Choice'
        
        # 删除所有现有的标签元素，确保只保留新配置的标签
        # 创建列表副本以避免在迭代时修改集合
        for existing_label in list(control_tag.findall('Label')):
            control_tag.remove(existing_label)
        for existing_label in list(control_tag.findall('Choice')):
            control_tag.remove(existing_label)
        
        # 添加新标签（只添加传入的标签列表中的标签）
        for label in labels:
            label_value = label.get('value') or label.get('name', '')
            if label_value:
                label_elem = ET.SubElement(control_tag, label_element_name)
                label_elem.set('value', label_value)
                if label.get('background'):
                    label_elem.set('background', label['background'])
        
        # 将XML转换回字符串
        xml_str = ET.tostring(root, encoding='unicode')
        
        # 格式化XML（可选，使输出更易读）
        try:
            dom = minidom.parseString(xml_str)
            xml_str = dom.toprettyxml(indent="  ")
            # 移除XML声明后的空行
            lines = xml_str.split('\n')
            if lines and lines[0].startswith('<?xml'):
                xml_str = '\n'.join([lines[0]] + [line for line in lines[1:] if line.strip()])
        except Exception:
            # 如果格式化失败，使用原始字符串
            pass
        
        return xml_str
    except ET.ParseError as e:
        logger.error(f"Error parsing XML config: {e}")
        return config_xml
    except Exception as e:
        logger.error(f"Error merging labels into config: {e}")
        return config_xml


def extract_labels_from_config(config_xml):
    """
    从XML配置中提取标签列表
    
    Args:
        config_xml: XML配置字符串
    
    Returns:
        list: 标签列表，格式：[{"value": "标签名", "background": "#颜色"}, ...]
    """
    if not config_xml:
        return []
    
    labels = []
    try:
        root = ET.fromstring(config_xml)
        
        # 查找所有Label和Choice元素
        for label_elem in root.findall(".//Label"):
            label_value = label_elem.get('value')
            if label_value:
                labels.append({
                    'value': label_value,
                    'background': label_elem.get('background', '')
                })
        
        for choice_elem in root.findall(".//Choice"):
            choice_value = choice_elem.get('value')
            if choice_value:
                labels.append({
                    'value': choice_value,
                    'background': ''  # Choice通常没有背景色
                })
    except Exception as e:
        logger.error(f"Error extracting labels from config: {e}")
    
    return labels


class TasksCenterFilterSet(FilterSet):
    """任务中心筛选器"""
    title = CharFilter(field_name='title', lookup_expr='icontains', help_text='搜索任务名称')
    search = CharFilter(method='filter_search', help_text='搜索任务名称或ID')
    status = CharFilter(method='filter_status', help_text='状态筛选')

    def filter_search(self, queryset, name, value):
        """搜索任务名称或ID"""
        if not value:
            return queryset
        try:
            # 尝试将搜索值转换为整数（任务ID）
            task_id = int(value)
            return queryset.filter(Q(id=task_id) | Q(title__icontains=value))
        except ValueError:
            # 如果不是数字，只搜索名称
            return queryset.filter(title__icontains=value)

    def filter_status(self, queryset, name, value):
        """根据状态筛选 - 状态筛选逻辑根据用户角色在视图中处理"""
        # 这里先不做筛选，在视图中根据用户角色处理
        return queryset

    class Meta:
        model = Project
        fields = ['title', 'search', 'status']


def get_user_role(user):
    """
    获取用户角色
    这里假设用户角色可以通过以下方式获取：
    1. 用户模型的role字段
    2. 或者通过权限判断
    3. 或者通过组织成员关系判断
    
    默认返回'admin'，实际使用时需要根据业务逻辑实现
    """
    # 尝试从用户对象获取role属性
    if hasattr(user, 'role') and user.role:
        # 如果role是关联对象，获取role的code
        if hasattr(user.role, 'code'):
            role_code = user.role.code
            # 超级管理员和管理员都视为admin角色，使用相同的状态筛选选项
            if role_code == 'super_admin' or role_code == 'admin':
                return 'admin'
            return role_code
        # 如果role是字符串或其他类型，直接返回
        role_str = str(user.role)
        if role_str == 'super_admin' or role_str == 'admin':
            return 'admin'
        return role_str
    
    # 如果没有role字段，可以根据权限判断
    # 这里简化处理，实际应该根据业务逻辑实现
    if user.is_staff or user.is_superuser:
        return 'admin'
    
    # 默认返回admin，实际使用时需要根据业务逻辑修改
    return 'admin'


def get_status_filters_for_role(role):
    """
    根据用户角色返回可用的状态筛选选项
    """
    status_filters = {
        'all': '全部',
    }
    
    if role == 'annotator':  # 标注员
        status_filters.update({
            'annotating': '标注中',
            'correction': '整改中',
            'quality_checking': '质检中',
            'recheck': '复检中',
            'reviewing': '审核中',
            'rechecking': '复核中',
            'completed': '已完成',
        })
    elif role == 'quality_checker':  # 质检员
        status_filters.update({
            'pending_quality_check': '待质检',
            'quality_checking': '质检中',
            'reviewing': '复核中',
            'completed': '已完成',
        })
    elif role == 'reviewer':  # 审核员
        status_filters.update({
            'pending_review': '待审核',
            'pending_recheck': '待复核',
            'completed': '已完成',
        })
    elif role == 'admin' or role == 'super_admin':  # 管理员和超级管理员
        status_filters.update({
            'draft': '草稿',
            'starting': '启动中',
            'annotating': '标注中',
            'correction': '整改中',
            'quality_checking': '质检中',
            'recheck': '复检中',
            'reviewing': '审核中',
            'rechecking': '复核中',
            'completed': '已完成',
        })
    # 外部用户默认只显示全部
    
    return status_filters


def filter_projects_by_status(queryset, status, role):
    """
    根据状态和角色筛选项目
    使用FSM状态进行筛选
    """
    # 使用FSM状态进行筛选（使用annotate添加状态注解，然后筛选）
    # 如果是标注员，即使状态是'all'，也要排除草稿状态的任务
    if role == 'annotator' and (not status or status == 'all'):
        from fsm.state_choices import ProjectStateChoices
        # 使用子查询来筛选状态，因为状态存储在FSM表中
        from fsm.state_models import ProjectState
        from django.db.models import Subquery, OuterRef
        # 先添加状态注解
        latest_state_subquery = Subquery(
            ProjectState.objects.filter(
                project_id=OuterRef('id')
            ).order_by('-id').values('state')[:1]
        )
        queryset = queryset.annotate(_current_state=latest_state_subquery)
        queryset = queryset.exclude(_current_state=ProjectStateChoices.CREATED)
        return queryset
    
    if not status or status == 'all':
        return queryset
    
    # 使用子查询来筛选状态，因为状态存储在FSM表中
    from fsm.state_models import ProjectState
    from django.db.models import Subquery, OuterRef, Q
    from fsm.state_choices import ProjectStateChoices
    
    # 先添加状态注解
    latest_state_subquery = Subquery(
        ProjectState.objects.filter(
            project_id=OuterRef('id')
        ).order_by('-id').values('state')[:1]
    )
    queryset = queryset.annotate(_current_state=latest_state_subquery)
    
    # 根据角色和状态进行筛选
    if role == 'annotator':
        # 标注员：全部、标注中、整改中、质检中、复检中、审核中、复核中、已完成
        if status == 'completed':
            # 已完成：状态为 COMPLETED
            queryset = queryset.filter(_current_state=ProjectStateChoices.COMPLETED)
        elif status == 'annotating':
            # 标注中：状态为 IN_PROGRESS 或 ANNOTATING
            queryset = queryset.filter(
                Q(_current_state=ProjectStateChoices.IN_PROGRESS) |
                Q(_current_state=ProjectStateChoices.ANNOTATING) |
                Q(_current_state='IN_PROGRESS') |
                Q(_current_state='ANNOTATING') |
                Q(_current_state='ANNOTATION_IN_PROGRESS')
            )
        elif status == 'correction':
            # 整改中：状态为 CORRECTION
            queryset = queryset.filter(
                Q(_current_state=ProjectStateChoices.CORRECTION) |
                Q(_current_state='CORRECTION')
            )
        elif status == 'quality_checking':
            # 质检中：状态为 QUALITY_CHECKING
            queryset = queryset.filter(
                Q(_current_state=ProjectStateChoices.QUALITY_CHECKING) |
                Q(_current_state='QUALITY_CHECKING')
            )
        elif status == 'recheck':
            # 复检中：状态为 RECHECK
            queryset = queryset.filter(
                Q(_current_state=ProjectStateChoices.RECHECK) |
                Q(_current_state='RECHECK')
            )
        elif status == 'reviewing':
            # 审核中：状态为 REVIEWING
            queryset = queryset.filter(
                Q(_current_state=ProjectStateChoices.REVIEWING) |
                Q(_current_state='REVIEWING')
            )
        elif status == 'rechecking':
            # 复核中：状态为 RECHECKING
            queryset = queryset.filter(
                Q(_current_state=ProjectStateChoices.RECHECKING) |
                Q(_current_state='RECHECKING')
            )
    elif role == 'quality_checker':
        # 质检员的状态筛选逻辑
        if status == 'completed':
            queryset = queryset.filter(_current_state=ProjectStateChoices.COMPLETED)
    elif role == 'reviewer':
        # 审核员的状态筛选逻辑
        if status == 'completed':
            queryset = queryset.filter(_current_state=ProjectStateChoices.COMPLETED)
    elif role == 'admin' or role == 'super_admin':
        # 管理员和超级管理员可以使用所有状态筛选
        state_mapping = {
            'draft': ProjectStateChoices.CREATED,
            'starting': ProjectStateChoices.STARTING,
            'annotating': [ProjectStateChoices.IN_PROGRESS, ProjectStateChoices.ANNOTATING],
            'correction': ProjectStateChoices.CORRECTION,
            'quality_checking': ProjectStateChoices.QUALITY_CHECKING,
            'recheck': ProjectStateChoices.RECHECK,
            'reviewing': ProjectStateChoices.REVIEWING,
            'rechecking': ProjectStateChoices.RECHECKING,
            'completed': ProjectStateChoices.COMPLETED,
        }
        if status in state_mapping:
            target_states = state_mapping[status]
            if isinstance(target_states, list):
                # 支持多个状态值（如标注中可以是IN_PROGRESS或ANNOTATING）
                queryset = queryset.filter(_current_state__in=target_states)
            else:
                queryset = queryset.filter(_current_state=target_states)
    
    return queryset


@extend_schema(
    tags=['Tasks Center'],
    summary='获取任务中心列表',
    description='根据用户角色返回任务列表，支持筛选和搜索',
    responses={
        200: OpenApiResponse(
            description='任务列表',
            response={
                'type': 'object',
                'properties': {
                    'count': {'type': 'integer'},
                    'results': {'type': 'array', 'items': {'type': 'object'}},
                    'user_role': {'type': 'string'},
                    'status_filters': {'type': 'object'},
                },
            },
        )
    },
)
class TasksCenterListAPI(generics.ListAPIView):
    """
    任务中心列表API
    支持：
    1. 根据用户角色返回不同的任务列表
    2. 状态筛选（根据角色不同显示不同选项）
    3. 搜索（任务名称/ID）
    """
    serializer_class = ProjectSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_class = TasksCenterFilterSet
    permission_classes = [IsAuthenticated]
    pagination_class = ProjectListPagination

    def get_queryset(self):
        """获取查询集"""
        user = self.request.user
        organization = user.active_organization
        
        # 获取用户角色
        role = get_user_role(user)
        
        # 基础查询：获取组织下的所有项目
        queryset = Project.objects.filter(organization=organization).order_by(
            '-created_at'
        )
        
        # 如果是标注员，需要过滤任务
        # 注意：由于JSONField的contains查找器在某些数据库后端不支持，
        # 我们将在list方法中进一步过滤分配给自己的任务
        if role == 'annotator':
            # 自己作为负责人的任务（通过ProjectMember）
            queryset = Project.objects.filter(
                organization=organization,
                members__user=user,
                members__enabled=True
            ).distinct()
        
        # 添加统计信息
        from projects.models import ProjectManager
        queryset = ProjectManager.with_counts_annotate(queryset, fields=[
            'id',
            'title',
            'task_number',
            'finished_task_number',
            'total_annotations_number',
        ])
        
        # 根据状态筛选（需要在with_counts_annotate之后调用，因为需要确保queryset有with_state方法）
        status = self.request.query_params.get('status', 'all')
        queryset = filter_projects_by_status(queryset, status, role)
        
        # 应用其他筛选（搜索等）
        filterset = self.filterset_class(self.request.GET, queryset=queryset)
        queryset = filterset.qs
        
        return queryset.prefetch_related('members', 'created_by')

    def list(self, request, *args, **kwargs):
        """重写list方法，添加角色和筛选选项信息"""
        user = request.user
        role = get_user_role(user)
        status_filters = get_status_filters_for_role(role)
        
        # 如果是标注员，需要先收集所有相关的项目ID（包括负责人和分配的）
        if role == 'annotator':
            from projects.models import Project
            organization = user.active_organization
            
            # 先获取作为负责人的项目ID
            manager_project_ids = set(
                Project.objects.filter(
                    organization=organization,
                    members__user=user,
                    members__enabled=True
                ).values_list('id', flat=True)
            )
            
            # 获取分配给当前用户的任务（通过task_config.task_members）
            # 由于JSONField的contains查找器在某些数据库后端不支持，
            # 我们需要在Python层面过滤
            # 为了性能优化，只检查那些不在负责人列表中的项目
            other_projects = Project.objects.filter(
                organization=organization
            ).exclude(id__in=manager_project_ids).only('id', 'task_config', 'task_config_draft')
            
            assigned_project_ids = []
            for project in other_projects:
                config = project.task_config or project.task_config_draft or {}
                task_members = config.get('task_members', [])
                # 检查task_members列表中是否有当前用户的ID
                if isinstance(task_members, list):
                    for member in task_members:
                        if isinstance(member, dict) and member.get('user_id') == user.id:
                            assigned_project_ids.append(project.id)
                            break
            
            # 合并所有相关项目ID
            all_project_ids = list(manager_project_ids | set(assigned_project_ids))
            
            # 如果没有相关项目，返回空查询集
            if not all_project_ids:
                queryset = Project.objects.none()
            else:
                # 使用收集到的ID重新构建queryset，确保应用所有筛选
                queryset = Project.objects.filter(
                    organization=organization,
                    id__in=all_project_ids
                ).order_by('-created_at')
                
                # 重新应用统计信息
                from projects.models import ProjectManager
                queryset = ProjectManager.with_counts_annotate(queryset, fields=[
                    'id',
                    'title',
                    'task_number',
                    'finished_task_number',
                    'total_annotations_number',
                ])
                
                # 应用状态筛选
                status = request.query_params.get('status', 'all')
                queryset = filter_projects_by_status(queryset, status, role)
                
                # 应用搜索筛选
                filterset = self.filterset_class(request.GET, queryset=queryset)
                queryset = filterset.qs
                
                queryset = queryset.prefetch_related('members', 'created_by')
        else:
            # 非标注员角色，使用原始的get_queryset逻辑
            queryset = self.filter_queryset(self.get_queryset())
        
        page = self.paginate_queryset(queryset)
        
        # 预先获取所有数据集信息，避免N+1查询
        from datasets.models import Dataset
        dataset_ids = set()
        instances_list = list(page if page is not None else queryset)
        for instance in instances_list:
            config = instance.task_config or instance.task_config_draft or {}
            dataset_id = config.get('dataset_id') or config.get('data_source_id')
            if dataset_id:
                dataset_ids.add(dataset_id)
        
        datasets_dict = {}
        if dataset_ids:
            datasets = Dataset.objects.filter(id__in=dataset_ids).values('id', 'name')
            datasets_dict = {d['id']: d['name'] for d in datasets}
        
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            # 为每个任务添加task_config和task_members信息
            results = []
            for item, instance in zip(serializer.data, page):
                # 从task_config或task_config_draft中获取配置
                config = instance.task_config or instance.task_config_draft or {}
                task_members = config.get('task_members', [])
                # 获取任务负责人ID列表
                task_managers = list(instance.members.values_list('user__id', flat=True))
                
                # 获取数据集名称
                dataset_id = config.get('dataset_id') or config.get('data_source_id')
                dataset_name = datasets_dict.get(dataset_id, '未关联') if dataset_id else '未关联'
                
                # 获取任务类型（从模板分类或模板ID推断）
                task_type_raw = config.get('template_category') or config.get('template_id') or '标注任务'
                # 将任务类型转换为中文显示
                task_type = get_task_type_display(task_type_raw)
                
                # 获取任务状态显示名称
                from fsm.state_manager import StateManager
                from fsm.state_choices import ProjectStateChoices
                from fsm.state_models import ProjectState
                
                # 先尝试从数据库直接查询状态（不依赖FSM是否启用）
                # 这样可以确保即使FSM未启用，也能获取到状态
                latest_state_record = ProjectState.objects.filter(
                    project_id=instance.id
                ).order_by('-id').first()
                
                current_state = None
                if latest_state_record:
                    current_state = latest_state_record.state
                else:
                    # 如果数据库中没有状态记录，尝试使用StateManager获取（可能从缓存获取）
                    current_state = StateManager.get_current_state_value(instance)
                
                state_display = current_state if current_state else None
                
                # 如果状态为空，默认设置为"草稿"（CREATED）
                if not state_display:
                    state_display = ProjectStateChoices.CREATED
                
                # 将FSM状态转换为中文显示（根据用户角色）
                # 标注员看到真实的任务状态（和管理员相同的映射，但草稿状态对标注员不可见）
                state_mapping = {
                    ProjectStateChoices.CREATED: '草稿',
                    ProjectStateChoices.STARTING: '启动中',
                    ProjectStateChoices.IN_PROGRESS: '标注中',
                    ProjectStateChoices.ANNOTATING: '标注中',
                    ProjectStateChoices.CORRECTION: '整改中',
                    ProjectStateChoices.QUALITY_CHECKING: '质检中',
                    ProjectStateChoices.RECHECK: '复检中',
                    ProjectStateChoices.REVIEWING: '审核中',
                    ProjectStateChoices.RECHECKING: '复核中',
                    ProjectStateChoices.COMPLETED: '已完成',
                    'CREATED': '草稿',
                    'STARTING': '启动中',
                    'IN_PROGRESS': '标注中',
                    'ANNOTATING': '标注中',
                    'ANNOTATION_IN_PROGRESS': '标注中',
                    'CORRECTION': '整改中',
                    'QUALITY_CHECKING': '质检中',
                    'RECHECK': '复检中',
                    'REVIEWING': '审核中',
                    'RECHECKING': '复核中',
                    'COMPLETED': '已完成',
                }
                state_display = state_mapping.get(state_display, '草稿')  # 如果映射失败，默认显示"草稿"
                
                # 添加额外字段
                item['task_config'] = config
                item['task_members'] = task_members
                item['task_managers'] = task_managers
                item['dataset_name'] = dataset_name
                item['task_type'] = task_type
                item['state_display'] = state_display
                results.append(item)
            
            response = self.get_paginated_response(results)
            # 添加额外信息
            response.data['user_role'] = role
            response.data['status_filters'] = status_filters
            return response
        
        serializer = self.get_serializer(queryset, many=True)
        # 为每个任务添加task_config和task_members信息
        results = []
        for item, instance in zip(serializer.data, queryset):
            # 从task_config或task_config_draft中获取配置
            config = instance.task_config or instance.task_config_draft or {}
            task_members = config.get('task_members', [])
            # 获取任务负责人ID列表
            task_managers = list(instance.members.values_list('user__id', flat=True))
            
            # 获取数据集名称
            dataset_id = config.get('dataset_id') or config.get('data_source_id')
            dataset_name = datasets_dict.get(dataset_id, '未关联') if dataset_id else '未关联'
            
            # 获取任务类型
            task_type_raw = config.get('template_category') or config.get('template_id') or '标注任务'
            # 将任务类型转换为中文显示
            task_type = get_task_type_display(task_type_raw)
            
            # 获取任务状态显示名称
            from fsm.state_manager import StateManager, get_fsm_cache
            from fsm.state_choices import ProjectStateChoices
            from fsm.state_models import ProjectState
            
            # 先尝试从数据库直接查询状态（不依赖FSM是否启用）
            # 这样可以确保即使FSM未启用，也能获取到状态
            latest_state_record = ProjectState.objects.filter(
                project_id=instance.id
            ).order_by('-id').first()
            
            current_state = None
            if latest_state_record:
                current_state = latest_state_record.state
                logger.debug(
                    f"Got state from DB: project_id={instance.id}, "
                    f"state={current_state}, "
                    f"record_id={latest_state_record.id}"
                )
            else:
                # 如果数据库中没有状态记录，尝试使用StateManager获取（可能从缓存获取）
                # 清除特定项目的缓存，确保获取最新状态
                cache_key = StateManager.get_cache_key(instance)
                fsm_cache = get_fsm_cache()
                fsm_cache.delete(cache_key)
                current_state = StateManager.get_current_state_value(instance)
                logger.debug(
                    f"Got state from StateManager: project_id={instance.id}, "
                    f"state={current_state}"
                )
            
            # 如果状态为空，默认设置为"草稿"（CREATED）
            if not current_state:
                current_state = ProjectStateChoices.CREATED
                logger.debug(
                    f"State is None, defaulting to CREATED: project_id={instance.id}"
                )
            
            # 将FSM状态转换为中文显示（根据用户角色）
            # 标注员看到真实的任务状态（和管理员相同的映射，但草稿状态对标注员不可见）
            state_mapping = {
                ProjectStateChoices.CREATED: '草稿',
                ProjectStateChoices.STARTING: '启动中',
                ProjectStateChoices.IN_PROGRESS: '标注中',
                ProjectStateChoices.ANNOTATING: '标注中',
                ProjectStateChoices.CORRECTION: '整改中',
                ProjectStateChoices.QUALITY_CHECKING: '质检中',
                ProjectStateChoices.RECHECK: '复检中',
                ProjectStateChoices.REVIEWING: '审核中',
                ProjectStateChoices.RECHECKING: '复核中',
                ProjectStateChoices.COMPLETED: '已完成',
                'CREATED': '草稿',
                'STARTING': '启动中',
                'IN_PROGRESS': '标注中',
                'ANNOTATING': '标注中',
                'ANNOTATION_IN_PROGRESS': '标注中',
                'CORRECTION': '整改中',
                'QUALITY_CHECKING': '质检中',
                'RECHECK': '复检中',
                'REVIEWING': '审核中',
                'RECHECKING': '复核中',
                'COMPLETED': '已完成',
            }
            state_display = state_mapping.get(current_state, '草稿')  # 如果映射失败，默认显示"草稿"
            
            # 添加额外字段
            item['task_config'] = config
            item['task_members'] = task_members
            item['task_managers'] = task_managers
            item['dataset_name'] = dataset_name
            item['task_type'] = task_type
            item['state'] = current_state  # 返回原始状态值
            item['state_display'] = state_display  # 返回中文显示名称
            results.append(item)
        
        response_data = {
            'count': len(results),
            'results': results,
            'user_role': role,
            'status_filters': status_filters,
        }
        return Response(response_data)


@extend_schema(
    tags=['Tasks Center'],
    summary='创建任务配置',
    description='创建新任务或保存任务配置草稿',
    request=TaskConfigSerializer,
    responses={
        201: OpenApiResponse(description='任务创建成功'),
        200: OpenApiResponse(description='草稿保存成功'),
    },
)
class TaskConfigCreateAPI(generics.CreateAPIView):
    """创建任务配置API"""
    serializer_class = TaskConfigSerializer
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_create)

    def create(self, request, *args, **kwargs):
        # 判断是保存草稿还是创建任务
        is_draft = request.data.get('save_as_draft', False)
        serializer = self.get_serializer(data=request.data, context={'save_as_draft': is_draft})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        
        # 构建任务配置对象
        # 兼容旧字段data_source_id，优先使用dataset_id
        dataset_id = data.get('dataset_id') or data.get('data_source_id')
        template_id = data.get('template_id')
        labels = data.get('labels', [])
        
        # 处理label_config：将标签合并到模板配置中
        label_config = None
        if template_id and labels:
            template_config = get_template_config_by_id(template_id)
            if template_config:
                label_config = merge_labels_into_config(template_config, labels)
            elif labels:
                # 如果找不到模板，但仍然有标签，记录警告
                logger.warning(f"Template {template_id} not found, cannot merge labels")
        
        task_config = {
            'dataset_id': dataset_id,
            'data_source_id': dataset_id,  # 保持兼容
            'task_members': data.get('task_members', []),
            'template_category': data.get('template_category'),
            'template_id': template_id,
            'preannotation_enabled': data.get('preannotation_enabled', False),
            'preannotation_model_id': data.get('preannotation_model_id'),
            'confidence_threshold': data.get('confidence_threshold'),
            'label_system_id': data.get('label_system_id'),
            'labels': labels,
            'quality_check_items': data.get('quality_check_items', []),
            'manual_check_percentage': data.get('manual_check_percentage'),
            'quality_checkers': data.get('quality_checkers', []),
            # 步骤6: 审核配置
            'review_mode': data.get('review_mode'),
            'min_reviewers': data.get('min_reviewers'),
            'require_manager_approval': data.get('require_manager_approval', True),
            'auto_assign_reviewers': data.get('auto_assign_reviewers', True),
            'review_completion_condition': data.get('review_completion_condition'),
            'sampling_review_percentage': data.get('sampling_review_percentage'),
            'reject_action': data.get('reject_action'),
            'correction_limit': data.get('correction_limit'),
            'require_reject_reason': data.get('require_reject_reason', True),
            'review_manual_only': data.get('review_manual_only', False),
            'review_completed_only': data.get('review_completed_only', True),
            'review_sort_mode': data.get('review_sort_mode'),
            'show_consistency_diff': data.get('show_consistency_diff', True),
            'show_standard_ref': data.get('show_standard_ref', True),
        }
        
        if is_draft:
            # 保存草稿
            project = Project.objects.create(
                title=data.get('task_name', '未命名任务'),
                description=data.get('task_description', ''),
                task_number_code=data.get('task_number_code'),
                planned_start_time=data.get('planned_start_time'),
                planned_end_time=data.get('planned_end_time'),
                task_config_draft=task_config,
                label_config=label_config,  # 保存合并后的label_config
                is_draft=True,
                organization=request.user.active_organization,
                created_by=request.user,
            )
            # 保存草稿时也保存任务负责人（0109变更：从所有用户中选择）
            if data.get('task_managers'):
                managers = User.objects.filter(
                    id__in=data.get('task_managers'),
                    active_organization=request.user.active_organization
                )
                # 创建成员关系
                if managers.exists():
                    ProjectMember.objects.bulk_create([
                        ProjectMember(project=project, user=manager, enabled=True)
                        for manager in managers
                    ])
            
            # 确保状态设置为草稿（CREATED）
            from fsm.state_manager import StateManager
            from fsm.state_choices import ProjectStateChoices
            from core.current_request import CurrentContext
            CurrentContext.set_user(request.user)
            try:
                current_state = StateManager.get_current_state_value(project)
                # 如果状态为空或不是CREATED，则初始化或设置为CREATED
                if current_state is None or current_state != ProjectStateChoices.CREATED:
                    # 使用execute_transition来确保状态被正确初始化
                    StateManager.execute_transition(
                        entity=project,
                        transition_name='project_created',
                        user=request.user
                    )
            except Exception as e:
                logger.warning(f"Failed to set project state to CREATED: {e}")
                # 如果execute_transition失败，尝试直接设置状态
                try:
                    StateManager.transition_state(
                        entity=project,
                        new_state=ProjectStateChoices.CREATED,
                        transition_name='project_created',
                        user=request.user,
                        organization_id=request.user.active_organization_id,
                        reason='初始化任务状态为草稿'
                    )
                except Exception as e2:
                    logger.error(f"Failed to set project state to CREATED via transition_state: {e2}")
            
            return Response({'id': project.id, 'message': '草稿保存成功'}, status=status.HTTP_200_OK)
        else:
            # 创建正式任务（默认状态也是草稿）
            project = Project.objects.create(
                title=data.get('task_name'),
                description=data.get('task_description', ''),
                task_number_code=data.get('task_number_code'),
                planned_start_time=data.get('planned_start_time'),
                planned_end_time=data.get('planned_end_time'),
                task_config=task_config,
                label_config=label_config,  # 保存合并后的label_config
                is_draft=False,
                organization=request.user.active_organization,
                created_by=request.user,
            )
            
            # 添加任务负责人（0109变更：从所有用户中选择）
            if data.get('task_managers'):
                managers = User.objects.filter(
                    id__in=data.get('task_managers'),
                    active_organization=request.user.active_organization
                )
                # 创建成员关系
                if managers.exists():
                    ProjectMember.objects.bulk_create([
                        ProjectMember(project=project, user=manager, enabled=True)
                        for manager in managers
                    ])
            
            # 确保状态设置为草稿（CREATED）- 任务默认状态为草稿
            from fsm.state_manager import StateManager
            from fsm.state_choices import ProjectStateChoices
            from core.current_request import CurrentContext
            CurrentContext.set_user(request.user)
            try:
                current_state = StateManager.get_current_state_value(project)
                if current_state != ProjectStateChoices.CREATED:
                    # 使用execute_transition来确保状态被正确初始化
                    StateManager.execute_transition(
                        entity=project,
                        transition_name='project_created',
                        user=request.user
                    )
            except Exception as e:
                logger.warning(f"Failed to set project state to CREATED: {e}")
            
            return Response({'id': project.id, 'message': '任务创建成功'}, status=status.HTTP_201_CREATED)


@extend_schema(
    tags=['Tasks Center'],
    summary='更新任务配置',
    description='更新已有任务的配置或保存草稿',
    request=TaskConfigSerializer,
    responses={
        200: OpenApiResponse(description='任务配置更新成功'),
    },
)
class TaskConfigUpdateAPI(generics.UpdateAPIView):
    """更新任务配置API"""
    serializer_class = TaskConfigSerializer
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(PATCH=all_permissions.projects_change, PUT=all_permissions.projects_change)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        # 判断是保存草稿还是更新配置
        is_draft = request.data.get('save_as_draft', False)
        serializer = self.get_serializer(data=request.data, partial=partial, context={'save_as_draft': is_draft})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        
        # 更新基本信息
        instance.title = data.get('task_name', instance.title)
        instance.description = data.get('task_description', instance.description)
        instance.task_number_code = data.get('task_number_code', instance.task_number_code)
        instance.planned_start_time = data.get('planned_start_time', instance.planned_start_time)
        instance.planned_end_time = data.get('planned_end_time', instance.planned_end_time)
        
        # 获取现有配置（优先使用 task_config，如果没有则使用 task_config_draft）
        existing_config = instance.task_config or instance.task_config_draft or {}
        
        # 检查验证后的数据中是否包含特定字段（用于判断是否使用新值）
        # 注意：对于 task_members，我们同时检查 request.data 和 validated_data
        # 因为序列化器可能在某些情况下不包含该字段，但前端确实发送了
        data_has_field = lambda field: field in data
        request_has_field = lambda field: field in request.data
        
        # 构建任务配置对象
        # 兼容旧字段data_source_id，优先使用dataset_id
        dataset_id = data.get('dataset_id') or data.get('data_source_id') or existing_config.get('dataset_id') or existing_config.get('data_source_id')
        template_id = data.get('template_id') or existing_config.get('template_id')
        labels = data.get('labels')
        if labels is None:
            labels = existing_config.get('labels', [])
        
        # 处理label_config：将标签合并到模板配置中
        label_config = None
        if template_id and labels:
            template_config = get_template_config_by_id(template_id)
            if template_config:
                label_config = merge_labels_into_config(template_config, labels)
            elif labels:
                # 如果找不到模板，但仍然有标签，记录警告
                logger.warning(f"Template {template_id} not found, cannot merge labels")
        
        # 处理 task_members：优先使用 validated_data，如果不存在则从 request.data 获取
        # 这样可以确保即使序列化器没有包含该字段，我们也能正确保存
        task_members = existing_config.get('task_members', [])
        if data_has_field('task_members'):
            task_members = data['task_members']
        elif request_has_field('task_members'):
            # 如果 validated_data 中没有，但从 request.data 中有，使用 request.data 中的值
            raw_task_members = request.data.get('task_members')
            if raw_task_members is not None:
                # 确保是列表格式
                if isinstance(raw_task_members, list):
                    task_members = raw_task_members
                else:
                    logger.warning(f"Invalid task_members format: {type(raw_task_members)}, expected list")
        
        # 合并现有配置和新数据，确保 task_members 等字段不会丢失
        # 如果验证后的数据中包含字段，使用新值；否则保留现有值
        task_config = {
            'dataset_id': dataset_id,
            'data_source_id': dataset_id,  # 保持兼容
            'task_members': task_members,  # 使用处理后的 task_members
            'template_category': data.get('template_category') if data_has_field('template_category') else existing_config.get('template_category'),
            'template_id': template_id,
            'preannotation_enabled': data.get('preannotation_enabled', False) if data_has_field('preannotation_enabled') else existing_config.get('preannotation_enabled', False),
            'preannotation_model_id': data.get('preannotation_model_id') if data_has_field('preannotation_model_id') else existing_config.get('preannotation_model_id'),
            'confidence_threshold': data.get('confidence_threshold') if data_has_field('confidence_threshold') else existing_config.get('confidence_threshold'),
            'label_system_id': data.get('label_system_id') if data_has_field('label_system_id') else existing_config.get('label_system_id'),
            'labels': labels,
            'quality_check_items': data.get('quality_check_items', []) if data_has_field('quality_check_items') else existing_config.get('quality_check_items', []),
            'manual_check_percentage': data.get('manual_check_percentage') if data_has_field('manual_check_percentage') else existing_config.get('manual_check_percentage'),
            'quality_checkers': data.get('quality_checkers', []) if data_has_field('quality_checkers') else existing_config.get('quality_checkers', []),
            # 步骤6: 审核配置
            'review_mode': data.get('review_mode') if data_has_field('review_mode') else existing_config.get('review_mode'),
            'min_reviewers': data.get('min_reviewers') if data_has_field('min_reviewers') else existing_config.get('min_reviewers'),
            'require_manager_approval': data.get('require_manager_approval', True) if data_has_field('require_manager_approval') else existing_config.get('require_manager_approval', True),
            'auto_assign_reviewers': data.get('auto_assign_reviewers', True) if data_has_field('auto_assign_reviewers') else existing_config.get('auto_assign_reviewers', True),
            'review_completion_condition': data.get('review_completion_condition') if data_has_field('review_completion_condition') else existing_config.get('review_completion_condition'),
            'sampling_review_percentage': data.get('sampling_review_percentage') if data_has_field('sampling_review_percentage') else existing_config.get('sampling_review_percentage'),
            'reject_action': data.get('reject_action') if data_has_field('reject_action') else existing_config.get('reject_action'),
            'correction_limit': data.get('correction_limit') if data_has_field('correction_limit') else existing_config.get('correction_limit'),
            'require_reject_reason': data.get('require_reject_reason', True) if data_has_field('require_reject_reason') else existing_config.get('require_reject_reason', True),
            'review_manual_only': data.get('review_manual_only', False) if data_has_field('review_manual_only') else existing_config.get('review_manual_only', False),
            'review_completed_only': data.get('review_completed_only', True) if data_has_field('review_completed_only') else existing_config.get('review_completed_only', True),
            'review_sort_mode': data.get('review_sort_mode') if data_has_field('review_sort_mode') else existing_config.get('review_sort_mode'),
            'show_consistency_diff': data.get('show_consistency_diff', True) if data_has_field('show_consistency_diff') else existing_config.get('show_consistency_diff', True),
            'show_standard_ref': data.get('show_standard_ref', True) if data_has_field('show_standard_ref') else existing_config.get('show_standard_ref', True),
        }
        
        if is_draft:
            instance.task_config_draft = task_config
            instance.is_draft = True
        else:
            instance.task_config = task_config
            instance.is_draft = False
        
        # 更新label_config
        if label_config is not None:
            instance.label_config = label_config
        
        instance.save()
        
        # 如果保存为草稿，确保状态设置为草稿（CREATED）
        if is_draft:
            from fsm.state_manager import StateManager
            from fsm.state_choices import ProjectStateChoices
            from core.current_request import CurrentContext
            CurrentContext.set_user(request.user)
            try:
                current_state = StateManager.get_current_state_value(instance)
                if current_state is None:
                    # 如果状态不存在，使用execute_transition初始化
                    StateManager.execute_transition(
                        entity=instance,
                        transition_name='project_created',
                        user=request.user
                    )
                elif current_state != ProjectStateChoices.CREATED:
                    # 如果状态存在但不是CREATED，使用transition_state转换状态
                    StateManager.transition_state(
                        entity=instance,
                        new_state=ProjectStateChoices.CREATED,
                        transition_name='project_revert_to_draft',
                        user=request.user,
                        organization_id=request.user.active_organization_id,
                        reason='保存任务草稿'
                    )
            except Exception as e:
                logger.warning(f"Failed to set project state to CREATED: {e}")
        
        # 更新任务负责人（0109变更：从所有用户中选择）
        if data.get('task_managers') is not None:
            managers = User.objects.filter(
                id__in=data.get('task_managers'),
                active_organization=request.user.active_organization
            )
            # 删除现有的成员关系
            ProjectMember.objects.filter(project=instance).delete()
            # 创建新的成员关系
            if managers.exists():
                ProjectMember.objects.bulk_create([
                    ProjectMember(project=instance, user=manager, enabled=True)
                    for manager in managers
                ])
        
        return Response({'id': instance.id, 'message': '任务配置更新成功'}, status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取任务配置',
    description='获取任务的配置信息',
    responses={
        200: OpenApiResponse(description='任务配置信息'),
    },
)
class TaskConfigRetrieveAPI(generics.RetrieveAPIView):
    """获取任务配置API"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        
        # 从task_config或task_config_draft中获取配置
        # 如果是草稿状态，优先读取task_config_draft；否则优先读取task_config
        if instance.is_draft and instance.task_config_draft:
            config = instance.task_config_draft
        else:
            config = instance.task_config or instance.task_config_draft or {}
        
        # 获取任务负责人ID列表（从ProjectMember获取）
        task_managers = list(instance.members.values_list('user__id', flat=True))
        
        # 确保task_members在响应中（从config中获取，如果没有则返回空列表）
        task_members = config.get('task_members', [])
        
        # 兼容旧数据：如果config中有data_source_id但没有dataset_id，则使用data_source_id作为dataset_id
        if 'dataset_id' not in config and 'data_source_id' in config:
            config['dataset_id'] = config.get('data_source_id')
        # 同时保持data_source_id字段（向后兼容）
        if 'dataset_id' in config and 'data_source_id' not in config:
            config['data_source_id'] = config.get('dataset_id')
        
        # 如果config中有labels，直接使用；否则从label_config中解析
        labels = config.get('labels', [])
        if not labels and instance.label_config:
            labels = extract_labels_from_config(instance.label_config)
            config['labels'] = labels
        
        response_data = {
            'id': instance.id,
            'task_name': instance.title,
            'task_number_code': instance.task_number_code,
            'task_description': instance.description,
            'planned_start_time': instance.planned_start_time,
            'planned_end_time': instance.planned_end_time,
            'task_managers': task_managers,
            'task_members': task_members,  # 明确返回task_members
            **config,
        }
        
        return Response(response_data)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取用户列表',
    description='获取所有用户列表（用于任务负责人选择等）',
    responses={
        200: OpenApiResponse(description='用户列表'),
    },
)
class AnnotatorsListAPI(generics.ListAPIView):
    """获取用户列表API（用于任务负责人选择等）"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 0109变更：从所有用户里面选择，而不仅仅是标注员
        users = User.objects.filter(
            active_organization=organization
        ).values('id', 'username', 'first_name', 'last_name')
        
        return Response(list(users))


@extend_schema(
    tags=['Tasks Center'],
    summary='获取审核员列表',
    description='获取可选的审核员列表',
    responses={
        200: OpenApiResponse(description='审核员列表'),
    },
)
class ReviewersListAPI(generics.ListAPIView):
    """获取审核员列表API"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 查询审核员角色，使用 select_related 优化查询
        reviewers = User.objects.filter(
            role__code='reviewer',
            active_organization=organization
        ).select_related('role').values('id', 'username', 'first_name', 'last_name')
        
        reviewers_list = list(reviewers)
        
        # 如果按角色查询结果为空，返回所有用户（用于兼容性，因为可能用户还没有分配角色）
        if not reviewers_list:
            # 如果没有找到审核员角色用户，返回所有用户
            all_users = User.objects.filter(
                active_organization=organization
            ).values('id', 'username', 'first_name', 'last_name')
            return Response(list(all_users))
        
        return Response(reviewers_list)


@extend_schema(
    tags=['Tasks Center'],
    summary='获取所有用户列表（用于添加成员）',
    description='获取所有用户列表，排除任务负责人（用于添加成员弹窗）',
    responses={
        200: OpenApiResponse(description='用户列表'),
    },
)
class AllUsersForMembersAPI(generics.ListAPIView):
    """获取所有用户列表API（用于添加成员弹窗）"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 获取所有用户
        users = User.objects.filter(
            active_organization=organization
        ).values('id', 'username', 'first_name', 'last_name')
        
        # 获取任务负责人ID列表（从请求参数中获取）
        task_managers = request.query_params.getlist('task_managers', [])
        if task_managers:
            try:
                task_manager_ids = [int(id) for id in task_managers]
                # 不过滤任务负责人，让前端处理显示和禁用
                # users = users.exclude(id__in=task_manager_ids)
            except ValueError:
                pass
        
        return Response(list(users))


@extend_schema(
    tags=['Tasks Center'],
    summary='获取质检员列表',
    description='获取可选的质检员列表',
    responses={
        200: OpenApiResponse(description='质检员列表'),
    },
)
class QualityCheckersListAPI(generics.ListAPIView):
    """获取质检员列表API"""
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(GET=all_permissions.projects_view)

    def list(self, request, *args, **kwargs):
        organization = request.user.active_organization
        # 尝试多种可能的角色代码：quality_inspector, quality_checker, qc
        quality_checkers = User.objects.filter(
            role__code__in=['quality_inspector', 'quality_checker', 'qc'],
            active_organization=organization
        ).select_related('role').values('id', 'username', 'first_name', 'last_name')
        
        quality_checkers_list = list(quality_checkers)
        
        # 如果按角色查询结果为空，返回所有用户（用于兼容性，因为可能用户还没有分配角色）
        if not quality_checkers_list:
            # 如果没有找到质检员角色用户，返回所有用户
            all_users = User.objects.filter(
                active_organization=organization
            ).values('id', 'username', 'first_name', 'last_name')
            return Response(list(all_users))
        
        return Response(quality_checkers_list)


@extend_schema(
    tags=['Tasks Center'],
    summary='启动任务',
    description='将任务从草稿状态启动为标注中状态',
    responses={
        200: OpenApiResponse(description='任务启动成功'),
        400: OpenApiResponse(description='任务状态不正确，无法启动'),
    },
)
class TaskStartAPI(generics.GenericAPIView):
    """启动任务API"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_change)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def post(self, request, pk):
        """启动任务：将任务从草稿状态转换为标注中状态"""
        project = self.get_object()
        
        # 获取当前状态
        from fsm.state_manager import StateManager
        from fsm.state_choices import ProjectStateChoices
        from core.current_request import CurrentContext
        
        CurrentContext.set_user(request.user)
        current_state = StateManager.get_current_state_value(project)
        
        # 以state为准：检查状态是否为草稿（CREATED）或为空
        # 如果状态为空，先初始化为CREATED，然后再转换为IN_PROGRESS
        is_created_state = (
            current_state == ProjectStateChoices.CREATED or 
            current_state == 'CREATED' or 
            current_state is None
        )
        
        # 以state为准：如果状态不是CREATED且不为空，则不允许启动
        if not is_created_state:
            return Response(
                {'error': f'只有草稿状态的任务才能启动，当前状态: {current_state}'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 使用事务确保状态转换和保存的原子性
        with transaction.atomic():
            # 如果状态为空，先初始化为CREATED
            # 注意：不能使用execute_transition('project_created')，因为它只在创建时执行
            # 对于已存在的项目，直接使用transition_state设置状态，并强制创建状态记录
            if current_state is None:
                try:
                    # 检查FSM是否启用
                    is_fsm_enabled = StateManager._is_fsm_enabled(user=request.user)
                    logger.info(
                        f"Initializing project state: project_id={project.id}, "
                        f"is_fsm_enabled={is_fsm_enabled}, "
                        f"user_id={request.user.id}, "
                        f"organization_id={request.user.active_organization_id}"
                    )
                    
                    # 如果FSM未启用，直接创建状态记录
                    if not is_fsm_enabled:
                        logger.warning(f"FSM is disabled, creating state record directly for project {project.id}")
                        from fsm.state_models import ProjectState
                        ProjectState.objects.create(
                            project=project,
                            state=ProjectStateChoices.CREATED,
                            previous_state=None,
                            transition_name='project_initialized',
                            triggered_by=request.user,
                            context_data={},
                            reason='初始化任务状态为草稿（FSM未启用）',
                            organization_id=request.user.active_organization_id,
                            created_by_id=project.created_by_id if project.created_by_id else None,
                        )
                        logger.info(f"State record created directly (FSM disabled) for project {project.id}")
                        current_state = ProjectStateChoices.CREATED
                    else:
                        # FSM已启用，使用transition_state
                        logger.info(f"FSM is enabled, using transition_state for project {project.id}")
                        success = StateManager.transition_state(
                            entity=project,
                            new_state=ProjectStateChoices.CREATED,
                            transition_name='project_initialized',
                            user=request.user,
                            organization_id=request.user.active_organization_id,
                            reason='初始化任务状态为草稿',
                            force_state_record=True  # 强制创建状态记录
                        )
                        logger.info(f"transition_state returned: success={success} for project {project.id}")
                        
                        if not success:
                            logger.error(f"transition_state returned False for project {project.id}")
                            return Response(
                                {'error': '初始化任务状态失败，请稍后重试'},
                                status=status.HTTP_500_INTERNAL_SERVER_ERROR
                            )
                        
                        # 清除特定项目的缓存，确保重新获取最新状态
                        from fsm.state_manager import get_fsm_cache
                        cache_key = StateManager.get_cache_key(project)
                        fsm_cache = get_fsm_cache()
                        fsm_cache.delete(cache_key)
                        logger.info(f"Cache cleared for project {project.id}, cache_key={cache_key}")
                        
                        # 验证状态记录是否真的被创建（直接查询数据库）
                        from fsm.state_models import ProjectState
                        latest_state_record = ProjectState.objects.filter(
                            project_id=project.id
                        ).order_by('-id').first()
                        
                        logger.info(
                            f"State record verification: project_id={project.id}, "
                            f"record_exists={latest_state_record is not None}, "
                            f"record_state={latest_state_record.state if latest_state_record else None}"
                        )
                        
                        if latest_state_record is None:
                            logger.error(
                                f"State record was not created in database after initialization: "
                                f"project_id={project.id}, "
                                f"is_fsm_enabled={is_fsm_enabled}, "
                                f"transition_state_returned={success}"
                            )
                            return Response(
                                {'error': '初始化任务状态失败，请稍后重试'},
                                status=status.HTTP_500_INTERNAL_SERVER_ERROR
                            )
                        
                        if latest_state_record.state != ProjectStateChoices.CREATED and latest_state_record.state != 'CREATED':
                            logger.error(
                                f"State record created but with wrong state: "
                                f"project_id={project.id}, "
                                f"expected=CREATED, "
                                f"got={latest_state_record.state}"
                            )
                            return Response(
                                {'error': '初始化任务状态失败，请稍后重试'},
                                status=status.HTTP_500_INTERNAL_SERVER_ERROR
                            )
                        
                        # 重新获取状态，确保初始化成功
                        current_state = StateManager.get_current_state_value(project)
                        logger.info(
                            f"State after initialization: project_id={project.id}, "
                            f"current_state={current_state}, "
                            f"db_state={latest_state_record.state}"
                        )
                        
                        if current_state != ProjectStateChoices.CREATED and current_state != 'CREATED':
                            # 如果状态仍然是None，可能是FSM未启用或缓存问题
                            # 但我们已经验证了数据库中有正确的状态记录，所以使用数据库中的状态
                            if current_state is None:
                                logger.warning(
                                    f"get_current_state_value returned None but state record exists in DB: "
                                    f"project_id={project.id}, "
                                    f"db_state={latest_state_record.state}, "
                                    f"using DB state"
                                )
                                current_state = latest_state_record.state
                            else:
                                logger.warning(
                                    f"get_current_state_value returned different state: "
                                    f"project_id={project.id}, "
                                    f"returned={current_state}, "
                                    f"db_state={latest_state_record.state}, "
                                    f"using DB state"
                                )
                                current_state = latest_state_record.state
                except Exception as e:
                    logger.error(
                        f"Failed to initialize project state to CREATED: "
                        f"project_id={project.id}, "
                        f"error={str(e)}",
                        exc_info=True
                    )
                    # 不显示技术错误信息，只显示用户友好的错误
                    return Response(
                        {'error': '初始化任务状态失败，请稍后重试'},
                        status=status.HTTP_500_INTERNAL_SERVER_ERROR
                    )
            
            # 确保状态是CREATED后再转换
            if current_state != ProjectStateChoices.CREATED and current_state != 'CREATED':
                return Response(
                    {'error': f'任务状态不正确，无法启动，当前状态: {current_state}'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # 先转换状态为STARTING（启动中）
            try:
                # 检查FSM是否启用
                is_fsm_enabled = StateManager._is_fsm_enabled(user=request.user)
                logger.info(
                    f"Transitioning project state to STARTING: project_id={project.id}, "
                    f"is_fsm_enabled={is_fsm_enabled}, "
                    f"current_state={current_state}, "
                    f"user_id={request.user.id}, "
                    f"organization_id={request.user.active_organization_id}"
                )
                
                # 如果FSM未启用，直接创建状态记录
                if not is_fsm_enabled:
                    logger.warning(f"FSM is disabled, creating state record directly for project {project.id}")
                    from fsm.state_models import ProjectState
                    ProjectState.objects.create(
                        project=project,
                        state=ProjectStateChoices.STARTING,
                        previous_state=current_state,
                        transition_name='task_starting',
                        triggered_by=request.user,
                        context_data={},
                        reason='管理员启动任务，开始异步迁移文件（FSM未启用）',
                        organization_id=request.user.active_organization_id,
                        created_by_id=project.created_by_id if project.created_by_id else None,
                    )
                    logger.info(f"State record created directly (FSM disabled) for project {project.id}, state=STARTING")
                else:
                    # FSM已启用，使用transition_state
                    logger.info(f"FSM is enabled, using transition_state for project {project.id}")
                    success = StateManager.transition_state(
                        entity=project,
                        new_state=ProjectStateChoices.STARTING,  # 使用STARTING表示启动中
                        transition_name='task_starting',
                        user=request.user,
                        organization_id=request.user.active_organization_id,
                        reason='管理员启动任务，开始异步迁移文件',
                        force_state_record=True  # 强制创建状态记录
                    )
                    logger.info(f"transition_state returned: success={success} for project {project.id}")
                    
                    if not success:
                        logger.error(
                            f"State transition to STARTING failed: "
                            f"project_id={project.id}, "
                            f"is_fsm_enabled={is_fsm_enabled}"
                        )
                        return Response(
                            {'error': '启动任务失败，请稍后重试'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR
                        )
                    
                    # 清除特定项目的缓存，确保后续查询能获取最新状态
                    from fsm.state_manager import get_fsm_cache
                    cache_key = StateManager.get_cache_key(project)
                    fsm_cache = get_fsm_cache()
                    fsm_cache.delete(cache_key)
                    logger.info(f"Cache cleared for project {project.id}, cache_key={cache_key}")
                
            except Exception as e:
                logger.error(
                    f"Failed to transition task state to STARTING: "
                    f"project_id={project.id}, "
                    f"error={str(e)}",
                    exc_info=True
                )
                # 不显示技术错误信息，只显示用户友好的错误
                return Response(
                    {'error': '启动任务失败，请稍后重试'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )
            
            # 状态转换成功后，再保存is_draft和配置
            project.is_draft = False
            # 如果任务配置在task_config_draft中，复制到task_config
            if project.task_config_draft and not project.task_config:
                project.task_config = project.task_config_draft
            
            # 根据task_config中的labels重新生成label_config，确保标签列表正确生效
            if project.task_config:
                task_config = project.task_config
                template_id = task_config.get('template_id')
                labels = task_config.get('labels', [])
                if template_id and labels:
                    template_config = get_template_config_by_id(template_id)
                    if template_config:
                        label_config = merge_labels_into_config(template_config, labels)
                        project.label_config = label_config
                    elif labels:
                        logger.warning(f"Template {template_id} not found when starting task, cannot merge labels")
            
            project.save()
            
            # 启动异步任务，从数据集迁移文件到项目的标注文件列表
            from projects.tasks import sync_dataset_files_to_project_background
            from core.redis import start_job_async_or_sync
            
            logger.info(f"Starting async file sync for project {project.id}")
            start_job_async_or_sync(
                sync_dataset_files_to_project_background,
                project.id,
                request.user.id,
                queue_name='high',
            )
        
        return Response({'message': '任务启动中，正在异步同步标注文件...', 'id': project.id}, status=status.HTTP_200_OK)


@extend_schema(
    tags=['Tasks Center'],
    summary='重置任务',
    description='将任务状态重置为草稿状态',
    responses={
        200: OpenApiResponse(description='任务重置成功'),
        400: OpenApiResponse(description='任务状态不正确，无法重置'),
    },
)
class TaskResetAPI(generics.GenericAPIView):
    """重置任务API"""
    queryset = Project.objects.all()
    permission_classes = [IsAuthenticated]
    permission_required = ViewClassPermission(POST=all_permissions.projects_change)

    def get_queryset(self):
        return Project.objects.filter(organization=self.request.user.active_organization)

    def post(self, request, pk):
        """重置任务：将任务状态重置为草稿状态"""
        project = self.get_object()
        
        # 获取当前状态
        from fsm.state_manager import StateManager
        from fsm.state_choices import ProjectStateChoices
        from core.current_request import CurrentContext
        from fsm.state_models import ProjectState
        
        CurrentContext.set_user(request.user)
        
        # 先从数据库直接查询当前状态（不依赖FSM是否启用）
        latest_state_record = ProjectState.objects.filter(
            project_id=project.id
        ).order_by('-id').first()
        
        current_state = None
        if latest_state_record:
            current_state = latest_state_record.state
            logger.info(
                f"Reset task - current state from DB: project_id={project.id}, "
                f"state={current_state}, record_id={latest_state_record.id}"
            )
        else:
            # 如果数据库中没有状态记录，尝试使用StateManager获取
            current_state = StateManager.get_current_state_value(project)
            logger.info(
                f"Reset task - current state from StateManager: project_id={project.id}, "
                f"state={current_state}"
            )
        
        # 以state为准：检查状态是否已经是草稿（CREATED）
        if current_state == ProjectStateChoices.CREATED or current_state == 'CREATED':
            return Response(
                {'error': '任务已经是草稿状态，无需重置'},
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # 如果状态为STARTING，检查权限：只有管理员或创建者可以重置
        if current_state == ProjectStateChoices.STARTING or current_state == 'STARTING':
            # 检查用户是否是管理员或创建者
            is_admin = request.user.is_staff or request.user.is_superuser
            is_creator = project.created_by_id == request.user.id
            
            # 检查用户角色（通过role字段）
            user_role = get_user_role(request.user)
            is_admin_role = user_role in ['admin', 'super_admin']
            
            if not (is_admin or is_creator or is_admin_role):
                return Response(
                    {'error': '只有管理员或任务创建者可以重置启动中的任务'},
                    status=status.HTTP_403_FORBIDDEN
                )
        
        # 如果状态为None，说明没有状态记录，直接创建CREATED状态
        if current_state is None:
            logger.warning(
                f"Reset task - no state record found, creating CREATED state: project_id={project.id}"
            )
        
        # 使用事务确保状态转换和保存的原子性
        with transaction.atomic():
            # 先转换状态为CREATED（确保状态转换成功后再保存is_draft）
            try:
                # 检查FSM是否启用
                is_fsm_enabled = StateManager._is_fsm_enabled(user=request.user)
                logger.info(
                    f"Resetting project state to CREATED: project_id={project.id}, "
                    f"is_fsm_enabled={is_fsm_enabled}, "
                    f"current_state={current_state}, "
                    f"user_id={request.user.id}, "
                    f"organization_id={request.user.active_organization_id}"
                )
                
                # 如果FSM未启用，直接创建状态记录
                if not is_fsm_enabled:
                    logger.warning(f"FSM is disabled, creating state record directly for project {project.id}")
                    ProjectState.objects.create(
                        project=project,
                        state=ProjectStateChoices.CREATED,
                        previous_state=current_state,
                        transition_name='task_reset',
                        triggered_by=request.user,
                        context_data={},
                        reason='管理员重置任务（FSM未启用）',
                        organization_id=request.user.active_organization_id,
                        created_by_id=project.created_by_id if project.created_by_id else None,
                    )
                    logger.info(f"State record created directly (FSM disabled) for project {project.id}, state=CREATED")
                else:
                    # FSM已启用，使用transition_state
                    logger.info(f"FSM is enabled, using transition_state for project {project.id}")
                    success = StateManager.transition_state(
                        entity=project,
                        new_state=ProjectStateChoices.CREATED,
                        transition_name='task_reset',
                        user=request.user,
                        organization_id=request.user.active_organization_id,
                        reason='管理员重置任务',
                        force_state_record=True  # 强制创建状态记录
                    )
                    logger.info(f"transition_state returned: success={success} for project {project.id}")
                    
                    if not success:
                        logger.error(
                            f"State transition to CREATED failed: "
                            f"project_id={project.id}, "
                            f"is_fsm_enabled={is_fsm_enabled}"
                        )
                        return Response(
                            {'error': '重置任务失败，请稍后重试'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR
                        )
                    
                    # 清除特定项目的缓存，确保后续查询能获取最新状态
                    from fsm.state_manager import get_fsm_cache
                    cache_key = StateManager.get_cache_key(project)
                    fsm_cache = get_fsm_cache()
                    fsm_cache.delete(cache_key)
                    logger.info(f"Cache cleared for project {project.id}, cache_key={cache_key}")
                    
                    # 验证状态记录是否真的被创建（直接查询数据库）
                    latest_state_record = ProjectState.objects.filter(
                        project_id=project.id
                    ).order_by('-id').first()
                    
                    logger.info(
                        f"State record verification: project_id={project.id}, "
                        f"record_exists={latest_state_record is not None}, "
                        f"record_state={latest_state_record.state if latest_state_record else None}, "
                        f"record_id={latest_state_record.id if latest_state_record else None}, "
                        f"total_records={ProjectState.objects.filter(project_id=project.id).count()}"
                    )
                    
                    if latest_state_record is None:
                        logger.error(
                            f"State record was not created in database after transition_state returned True: "
                            f"project_id={project.id}, "
                            f"is_fsm_enabled={is_fsm_enabled}, "
                            f"transition_state_returned={success}, "
                            f"target_state=CREATED"
                        )
                        return Response(
                            {'error': '重置任务失败，请稍后重试'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR
                        )
                    
                    if latest_state_record.state != ProjectStateChoices.CREATED and latest_state_record.state != 'CREATED':
                        logger.error(
                            f"State record created but with wrong state: "
                            f"project_id={project.id}, "
                            f"expected=CREATED, "
                            f"got={latest_state_record.state}, "
                            f"record_id={latest_state_record.id}"
                        )
                        return Response(
                            {'error': '重置任务失败，请稍后重试'},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR
                        )
                
            except Exception as e:
                logger.error(
                    f"Failed to reset task state: "
                    f"project_id={project.id}, "
                    f"error={str(e)}",
                    exc_info=True
                )
                # 不显示技术错误信息，只显示用户友好的错误
                return Response(
                    {'error': '重置任务失败，请稍后重试'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )
            
            # 状态转换成功后，再保存is_draft，并清空待标注文件列表（tasks）
            project.is_draft = True
            
            # 清空任务中的待标注文件列表
            from tasks.models import Task
            deleted_count, _ = Task.objects.filter(project=project).delete()
            logger.info(f"Deleted {deleted_count} tasks for project {project.id} during reset")
            
            project.save()
            
            # 最终验证：再次从数据库查询状态，确保状态记录已创建
            final_state_record = ProjectState.objects.filter(
                project_id=project.id
            ).order_by('-id').first()
            
            logger.info(
                f"Final state record check after reset: project_id={project.id}, "
                f"record_exists={final_state_record is not None}, "
                f"record_state={final_state_record.state if final_state_record else None}, "
                f"total_records={ProjectState.objects.filter(project_id=project.id).count()}"
            )
            
            if final_state_record is None:
                logger.error(
                    f"CRITICAL: State record not found after task reset: "
                    f"project_id={project.id}, "
                    f"is_fsm_enabled={StateManager._is_fsm_enabled(user=request.user)}"
                )
                return Response(
                    {'error': '重置任务失败，状态记录未创建，请稍后重试'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )
            
            # 验证状态是否为CREATED
            if final_state_record.state != ProjectStateChoices.CREATED and final_state_record.state != 'CREATED':
                logger.error(
                    f"CRITICAL: Final state record has wrong state: "
                    f"project_id={project.id}, "
                    f"expected=CREATED, "
                    f"got={final_state_record.state}"
                )
                return Response(
                    {'error': '重置任务失败，状态不正确，请稍后重试'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )
        
        return Response({'message': '任务重置成功', 'id': project.id}, status=status.HTTP_200_OK)

