# 数据标准数据库迁移说明

## 概述
数据标准功能已从临时内存存储迁移到数据库持久化存储。现在所有数据标准和标准条目都会保存到数据库中，服务重启后数据不会丢失。

## 运行数据库迁移

1. **创建迁移文件**：
   ```bash
   cd label-studio
   python manage.py makemigrations data_standards
   ```

2. **应用迁移**：
   ```bash
   python manage.py migrate data_standards
   ```

## 数据库表结构

- `data_standards`: 数据标准主表
- `standard_series`: 标准系列表
- `standard_items`: 标准条目表

## 注意事项

- 迁移后，之前内存中的数据会丢失（这是正常的，因为内存存储是临时的）
- 所有新的数据标准和标准条目都会持久化到数据库
- 保存草稿和正式保存都会持久化到数据库

