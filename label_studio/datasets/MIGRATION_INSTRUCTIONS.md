# 数据集数据库迁移说明

## 概述
数据集功能已从临时内存存储迁移到数据库持久化存储。现在所有数据集都会保存到数据库中，服务重启后数据不会丢失。

## 运行数据库迁移

1. **创建迁移文件**：
   ```bash
   cd label-studio
   python manage.py makemigrations datasets
   ```

2. **应用迁移**：
   ```bash
   python manage.py migrate datasets
   ```

## 数据库表结构

- `datasets`: 数据集主表
- `dataset_tasks`: 数据集与任务的关联表（多对多关系）

## 注意事项

- 迁移后，之前内存中的数据会丢失（这是正常的，因为内存存储是临时的）
- 所有新的数据集都会持久化到数据库
- 数据集会自动从关联的数据源继承分组信息

