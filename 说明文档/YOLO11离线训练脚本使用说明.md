# YOLO11 目标检测离线训练脚本使用说明

本文说明 `label-studio` 仓库内 **YOLO11 目标检测**离线训练 CLI 的用途、环境与常用用法。该能力独立于 **Label Studio Web 服务**：不随 Django 启动，需在具备 PyTorch / GPU（或 Apple Silicon MPS）的机器上单独执行。

**关联设计**：`ls/doc/02-dr/08 模型管理/08.01 YOLO11目标检测离线训练设计.md`  
**代码入口**：`ls/label-studio/label_studio/train_predict/yolo/train_yolo11_detect.py`

---

## 1. 脚本做什么

- 读取从中台或 Label Studio **导出的 YOLO 检测格式**数据集（含 `dataset.yaml` / `data.yaml` 或 `classes.txt`，以及图片与同名 `.txt` 标注）。
- 若导出包**未划分** train/val/test，可按比例自动划分并生成 Ultralytics 可用的目录与 `dataset.yaml`。
- 调用 **Ultralytics YOLO11** 做检测任务训练，将权重与日志写入指定工程目录。

---

## 2. 环境准备

| 项 | 说明 |
|:---|:---|
| Python | 建议 3.10+（与 `label-studio` 的 `requires-python` 一致） |
| 依赖 | `pip install "label-studio[train-yolo]"` 或自行安装 `ultralytics`（会拉取 PyTorch 等） |
| 工作目录 | 在 **`ls/label-studio` 根目录**执行，并设置 `PYTHONPATH=.`（或已 `pip install -e .` 安装本包） |

训练为**重计算任务**，建议在 GPU（Linux/Windows：`CUDA`）或 **macOS**（`MPS`）上运行；脚本在未指定 `--device` 时会自动选择：`cuda:0` / `mps` / `cpu`（见下文）。

---

## 3. 数据准备（简要）

- 导出格式为 **YOLO 目标检测**（非分割/关键点等；当前脚本仅实现 detect）。
- 典型布局：根目录下 `images/` 与 `labels/`，或扁平目录中图片与同名 `.txt`；类别名来自 `dataset.yaml` 或 `classes.txt`。
- 未划分集合时，用 `--split 训练比例 验证比例 测试比例`（三者之和为 1；测试可为 0）。划分结果默认写在 `<data>/_yolo_split`，也可用 `--split-out` 指定。

若已自行划分并准备好 `dataset.yaml`，可加 **`--skip-split`**，此时 `--data` 指向该 yaml 或其所在目录。

---

## 4. 最小示例

在 `ls/label-studio` 下：

```bash
cd /path/to/ls/label-studio
export PYTHONPATH=.

python -m label_studio.train_predict.yolo.train_yolo11_detect \
  --data /path/to/yolo_export \
  --split 0.8 0.2 0 \
  --model /path/to/yolo11n.pt \
  --workspace /path/to/my_runs \
  --name exp01 \
  --epochs 100 \
  --batch 16
```

- **`--model`**：可为 Ultralytics 模型名（如 `yolo11n.pt`，可能联网下载），或**本机 `.pt` 路径**（推荐离线环境；路径须真实存在）。
- **`--workspace` + `--name`**：训练产出目录为 **`<workspace>/<name>/`**（内含 `weights/` 等）。也可用 **`--output-dir /完整/路径/到/一次运行目录`** 一次指定（父目录为 workspace，最后一级为 run 名）。
- 不传 **`--device`** 时：非 macOS 且可用 CUDA 则默认 `cuda:0`；macOS 则默认 `mps`（若可用）否则 `cpu`。需要强制 CPU 时：`--device cpu`。

查看全部参数：

```bash
python -m label_studio.train_predict.yolo.train_yolo11_detect --help
```

---

## 5. 运行时可关注日志

- `Using local pretrained weights:`：使用了本机权重路径。
- `Training run output directory:`：本次训练结果根目录。
- `Using device:`：实际使用的设备（`cuda:0` / `mps` / `cpu`）。
- **macOS**：若曾出现 `OMP: Error #15`（多份 `libomp`），脚本会在加载 PyTorch 前自动设置 `KMP_DUPLICATE_LIB_OK=TRUE`（若环境中未设置）；也可在 shell 中手动 `export KMP_DUPLICATE_LIB_OK=TRUE`。

---

## 6. 常见问题（极简）

| 现象 | 建议 |
|:---|:---|
| 找不到模块 `label_studio.train_predict` | 确认当前在 `label-studio` 根目录且 `PYTHONPATH=.` 或已可编辑安装本包。 |
| 离线机无法下载 `yolo11n.pt` | 使用 `--model /本机/路径/xxx.pt`。 |
| 显存不足 | 降低 `--batch` 或 `--imgsz`。 |

更细的接口与边界以 **02-dr** 设计文档为准；发布变更见 `release-note-draft.md` / `release Note.md`。
