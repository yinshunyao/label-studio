import io
import json
import zipfile

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from data_import.models import FileUpload
from projects.models import Project
from tasks.models import Prediction, Task, TaskOperationLog
from users.models import User


@pytest.mark.django_db
def test_import_native_json_creates_annotation_and_oplog(settings):
    user = User.objects.create(username="admin", email="admin@example.com")
    project = Project.objects.create(
        title="p1",
        organization=user.active_organization,
        created_by=user,
        label_config="""
<View>
  <Image name="image" value="$image"/>
  <RectangleLabels name="label" toName="image">
    <Label value="cat"/>
  </RectangleLabels>
</View>
""".strip(),
        task_config={
            "import_enabled": True,
            "import_source": "auto_scan",
            "import_format": "native_json",
            "import_file_upload_id": None,
            "import_zip_path": None,
        },
    )
    task = Task.objects.create(project=project, data={"data_file": "local-storage://img1.jpg", "image": "local-storage://img1.jpg"})

    payload = [
        {
            "data": {"image": "img1.jpg"},
            "annotations": [{"result": [{"from_name": "label", "to_name": "image", "type": "rectanglelabels", "value": {}}]}],
        }
    ]
    # auto_scan: emulate result.json in co-located dir (local-storage only)
    upload = FileUpload.objects.create(
        user=user,
        project=project,
        file=SimpleUploadedFile("result.json", json.dumps(payload).encode("utf-8"), content_type="application/json"),
    )
    # for this unit test we still pass through import_file_upload_id as a stable import_id
    project.task_config["import_file_upload_id"] = upload.id
    project.save(update_fields=["task_config"])

    from projects.tasks import _import_existing_annotations_if_enabled

    _import_existing_annotations_if_enabled(project, user)

    assert Prediction.objects.filter(project=project, task=task, model_version="import").count() == 1
    assert TaskOperationLog.objects.filter(project=project, task=task, action="annotation_imported").count() == 1


@pytest.mark.django_db
def test_import_coco_zip_bbox_success(settings):
    user = User.objects.create(username="admin2", email="admin2@example.com")
    project = Project.objects.create(
        title="p2",
        organization=user.active_organization,
        created_by=user,
        label_config="""
<View>
  <Image name="image" value="$image"/>
  <RectangleLabels name="label" toName="image">
    <Label value="cat"/>
  </RectangleLabels>
</View>
""".strip(),
        task_config={
            "import_enabled": True,
            "import_source": "zip_upload",
            "import_format": "coco",
            "import_file_upload_id": None,
            "import_zip_path": None,
        },
    )
    task = Task.objects.create(project=project, data={"data_file": "local-storage://img1.jpg", "image": "local-storage://img1.jpg"})

    coco = {
        "images": [{"id": 1, "file_name": "img1.jpg", "width": 100, "height": 100}],
        "categories": [{"id": 1, "name": "cat"}],
        "annotations": [{"id": 1, "image_id": 1, "category_id": 1, "bbox": [10, 10, 20, 30]}],
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("annotations.json", json.dumps(coco))
    buf.seek(0)

    upload = FileUpload.objects.create(
        user=user,
        project=project,
        file=SimpleUploadedFile("coco.zip", buf.read(), content_type="application/zip"),
    )
    # store to a temp path under BASE_DATA_DIR for zip_upload
    import os
    import uuid
    zip_root = os.path.join(settings.BASE_DATA_DIR, "data", "annotation_import", str(project.id))
    os.makedirs(zip_root, exist_ok=True)
    zip_path = os.path.join(zip_root, f"{uuid.uuid4().hex[:8]}-coco.zip")
    with open(zip_path, "wb") as f:
        f.write(upload.file.read())
    project.task_config["import_zip_path"] = os.path.relpath(zip_path, settings.BASE_DATA_DIR)
    project.task_config["import_file_upload_id"] = upload.id
    project.save(update_fields=["task_config"])

    from projects.tasks import _import_existing_annotations_if_enabled

    _import_existing_annotations_if_enabled(project, user)

    pred = Prediction.objects.filter(project=project, task=task, model_version="import").first()
    assert pred is not None
    assert isinstance(pred.result, list)
    assert len(pred.result) == 1
    assert TaskOperationLog.objects.filter(project=project, task=task, action="annotation_imported").count() == 1


@pytest.mark.django_db
def test_import_coco_zip_result_json_uuid_double_underscore_file_name(settings):
    """COCO 导出 result.json 中 file_name 为 images/uuid__road0.png 时，任务媒体为 road0.png 应对齐。"""
    import os
    import uuid

    user = User.objects.create(username="admin_coco2", email="admin_coco2@example.com")
    project = Project.objects.create(
        title="p_coco2",
        organization=user.active_organization,
        created_by=user,
        label_config="""
<View>
  <Image name="image" value="$image"/>
  <RectangleLabels name="label" toName="image">
    <Label value="cat"/>
  </RectangleLabels>
</View>
""".strip(),
        task_config={
            "import_enabled": True,
            "import_source": "zip_upload",
            "import_format": "coco",
            "import_file_upload_id": None,
            "import_zip_path": None,
        },
    )
    task = Task.objects.create(
        project=project,
        data={"data_file": "local-storage://road0.png", "image": "local-storage://road0.png"},
    )

    coco = {
        "images": [{"id": 0, "file_name": "images/914fb163__road0.png", "width": 100, "height": 100}],
        "categories": [{"id": 0, "name": "cat"}],
        "annotations": [{"id": 1, "image_id": 0, "category_id": 0, "bbox": [10, 10, 20, 30]}],
    }
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("result.json", json.dumps(coco))
    buf.seek(0)

    upload = FileUpload.objects.create(
        user=user,
        project=project,
        file=SimpleUploadedFile("coco2.zip", buf.read(), content_type="application/zip"),
    )
    zip_root = os.path.join(settings.BASE_DATA_DIR, "data", "annotation_import", str(project.id))
    os.makedirs(zip_root, exist_ok=True)
    zip_path = os.path.join(zip_root, f"{uuid.uuid4().hex[:8]}-coco2.zip")
    with open(zip_path, "wb") as f:
        f.write(upload.file.read())
    project.task_config["import_zip_path"] = os.path.relpath(zip_path, settings.BASE_DATA_DIR)
    project.task_config["import_file_upload_id"] = upload.id
    project.save(update_fields=["task_config"])

    from projects.tasks import _import_existing_annotations_if_enabled

    _import_existing_annotations_if_enabled(project, user)

    pred = Prediction.objects.filter(project=project, task=task, model_version="import").first()
    assert pred is not None
    assert len(pred.result) == 1


@pytest.mark.django_db
def test_import_yolo_zip_labels_only_matches_task_media(settings):
    """YOLO 导出包常仅含 labels/*.txt + classes.txt；图片在项目任务媒体中，须在 zip 内无图时仍能导入。"""
    import os
    import uuid

    from PIL import Image

    user = User.objects.create(username="admin_yolo", email="admin_yolo@example.com")
    project = Project.objects.create(
        title="p_yolo",
        organization=user.active_organization,
        created_by=user,
        label_config="""
<View>
  <Image name="image" value="$image"/>
  <RectangleLabels name="label" toName="image">
    <Label value="cat"/>
  </RectangleLabels>
</View>
""".strip(),
        task_config={
            "import_enabled": True,
            "import_source": "zip_upload",
            "import_format": "yolo",
            "import_file_upload_id": None,
            "import_zip_path": None,
        },
    )
    data_root = settings.DATA_ROOT_DIR
    os.makedirs(data_root, exist_ok=True)
    img_path = os.path.join(data_root, "yolo_zip_img.jpg")
    Image.new("RGB", (100, 80), color=(128, 128, 128)).save(img_path, format="JPEG")
    task = Task.objects.create(
        project=project,
        data={
            "data_file": "local-storage://yolo_zip_img.jpg",
            "image": "local-storage://yolo_zip_img.jpg",
        },
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("classes.txt", "cat\n")
        zf.writestr("labels/yolo_zip_img.txt", "0 0.5 0.5 0.25 0.25\n")
    buf.seek(0)

    upload = FileUpload.objects.create(
        user=user,
        project=project,
        file=SimpleUploadedFile("yolo.zip", buf.read(), content_type="application/zip"),
    )
    zip_root = os.path.join(settings.BASE_DATA_DIR, "data", "annotation_import", str(project.id))
    os.makedirs(zip_root, exist_ok=True)
    zip_path = os.path.join(zip_root, f"{uuid.uuid4().hex[:8]}-yolo.zip")
    with open(zip_path, "wb") as f:
        f.write(upload.file.read())
    project.task_config["import_zip_path"] = os.path.relpath(zip_path, settings.BASE_DATA_DIR)
    project.task_config["import_file_upload_id"] = upload.id
    project.save(update_fields=["task_config"])

    from projects.tasks import _import_existing_annotations_if_enabled

    _import_existing_annotations_if_enabled(project, user)

    pred = Prediction.objects.filter(project=project, task=task, model_version="import").first()
    assert pred is not None
    assert isinstance(pred.result, list)
    assert len(pred.result) == 1
    assert pred.result[0]["value"]["rectanglelabels"] == ["cat"]
    assert TaskOperationLog.objects.filter(project=project, task=task, action="annotation_imported").count() == 1


@pytest.mark.django_db
def test_import_yolo_zip_matches_uuid_prefixed_media_basename(settings):
    """标签为 foo.txt 时，任务媒体名为 8位hex-foo.jpg 亦应对齐（与导出/上传重命名一致）。"""
    import os
    import uuid

    from PIL import Image

    user = User.objects.create(username="admin_yolo2", email="admin_yolo2@example.com")
    project = Project.objects.create(
        title="p_yolo2",
        organization=user.active_organization,
        created_by=user,
        label_config="""
<View>
  <Image name="image" value="$image"/>
  <RectangleLabels name="label" toName="image">
    <Label value="cat"/>
  </RectangleLabels>
</View>
""".strip(),
        task_config={
            "import_enabled": True,
            "import_source": "zip_upload",
            "import_format": "yolo",
            "import_file_upload_id": None,
            "import_zip_path": None,
        },
    )
    data_root = settings.DATA_ROOT_DIR
    os.makedirs(data_root, exist_ok=True)
    img_name = "abcd1234-roadimg.jpg"
    img_path = os.path.join(data_root, img_name)
    Image.new("RGB", (100, 80), color=(128, 128, 128)).save(img_path, format="JPEG")
    task = Task.objects.create(
        project=project,
        data={
            "data_file": f"local-storage://{img_name}",
            "image": f"local-storage://{img_name}",
        },
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("classes.txt", "cat\n")
        zf.writestr("labels/roadimg.txt", "0 0.5 0.5 0.25 0.25\n")
    buf.seek(0)

    upload = FileUpload.objects.create(
        user=user,
        project=project,
        file=SimpleUploadedFile("yolo2.zip", buf.read(), content_type="application/zip"),
    )
    zip_root = os.path.join(settings.BASE_DATA_DIR, "data", "annotation_import", str(project.id))
    os.makedirs(zip_root, exist_ok=True)
    zip_path = os.path.join(zip_root, f"{uuid.uuid4().hex[:8]}-yolo2.zip")
    with open(zip_path, "wb") as f:
        f.write(upload.file.read())
    project.task_config["import_zip_path"] = os.path.relpath(zip_path, settings.BASE_DATA_DIR)
    project.task_config["import_file_upload_id"] = upload.id
    project.save(update_fields=["task_config"])

    from projects.tasks import _import_existing_annotations_if_enabled

    _import_existing_annotations_if_enabled(project, user)

    pred = Prediction.objects.filter(project=project, task=task, model_version="import").first()
    assert pred is not None
    assert len(pred.result) == 1


@pytest.mark.django_db
def test_import_yolo_zip_matches_uuid_double_underscore_label_stem(settings):
    """标签为 {uuid}__road134.txt 时，任务媒体名为 road134.png 应对齐（数据集导出再导入常见）。"""
    import os
    import uuid

    from PIL import Image

    user = User.objects.create(username="admin_yolo3", email="admin_yolo3@example.com")
    project = Project.objects.create(
        title="p_yolo3",
        organization=user.active_organization,
        created_by=user,
        label_config="""
<View>
  <Image name="image" value="$image"/>
  <RectangleLabels name="label" toName="image">
    <Label value="cat"/>
  </RectangleLabels>
</View>
""".strip(),
        task_config={
            "import_enabled": True,
            "import_source": "zip_upload",
            "import_format": "yolo",
            "import_file_upload_id": None,
            "import_zip_path": None,
        },
    )
    data_root = settings.DATA_ROOT_DIR
    os.makedirs(data_root, exist_ok=True)
    img_name = "road134.png"
    img_path = os.path.join(data_root, img_name)
    Image.new("RGB", (100, 80), color=(128, 128, 128)).save(img_path, format="PNG")
    task = Task.objects.create(
        project=project,
        data={
            "data_file": f"local-storage://{img_name}",
            "image": f"local-storage://{img_name}",
        },
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("classes.txt", "cat\n")
        zf.writestr("labels/a469063c__road134.txt", "0 0.5 0.5 0.25 0.25\n")
    buf.seek(0)

    upload = FileUpload.objects.create(
        user=user,
        project=project,
        file=SimpleUploadedFile("yolo3.zip", buf.read(), content_type="application/zip"),
    )
    zip_root = os.path.join(settings.BASE_DATA_DIR, "data", "annotation_import", str(project.id))
    os.makedirs(zip_root, exist_ok=True)
    zip_path = os.path.join(zip_root, f"{uuid.uuid4().hex[:8]}-yolo3.zip")
    with open(zip_path, "wb") as f:
        f.write(upload.file.read())
    project.task_config["import_zip_path"] = os.path.relpath(zip_path, settings.BASE_DATA_DIR)
    project.task_config["import_file_upload_id"] = upload.id
    project.save(update_fields=["task_config"])

    from projects.tasks import _import_existing_annotations_if_enabled

    _import_existing_annotations_if_enabled(project, user)

    pred = Prediction.objects.filter(project=project, task=task, model_version="import").first()
    assert pred is not None
    assert len(pred.result) == 1


@pytest.mark.django_db
def test_get_predictions_for_prelabeling_includes_import_prediction_when_no_ml(settings):
    """next_task 序列化依赖 get_predictions_for_prelabeling；无 ML 配置时仍须返回平台 import/pre_annotate 预测。"""
    user = User.objects.create(username="admin3", email="admin3@example.com")
    project = Project.objects.create(
        title="p3",
        organization=user.active_organization,
        created_by=user,
        show_collab_predictions=False,
        model_version=None,
    )
    task = Task.objects.create(project=project, data={"image": "local-storage://x.jpg"})
    Prediction.objects.create(task=task, project=project, result=[{"id": "t1"}], model_version="import")
    qs = task.get_predictions_for_prelabeling()
    assert qs.count() == 1
    assert qs.first().model_version == "import"

