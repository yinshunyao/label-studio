# 数据源管理模块 - 数据库迁移说明

## 运行迁移

要创建 `data_sources` 表，请运行以下命令：

```bash
# 进入项目根目录（label-studio）
cd label-studio

# 运行迁移
python label_studio/manage.py migrate data_sources
```

或者运行所有迁移：

```bash
python label_studio/manage.py migrate
```

## 验证迁移

迁移成功后，你可以通过以下方式验证：

1. **检查数据库表是否存在**：
   ```bash
   python label_studio/manage.py dbshell
   # 然后执行：
   .tables  # SQLite
   # 或
   \dt  # PostgreSQL
   # 或
   SHOW TABLES;  # MySQL
   ```

2. **检查迁移状态**：
   ```bash
   python label_studio/manage.py showmigrations data_sources
   ```

## 如果遇到问题

### 问题1: "no such table: data_sources"

**原因**：迁移还没有运行。

**解决方案**：
```bash
python label_studio/manage.py migrate data_sources
```

### 问题2: "App 'data_sources' could not be found"

**原因**：应用没有正确注册。

**解决方案**：
1. 检查 `label_studio/core/settings/base.py` 中的 `INSTALLED_APPS` 是否包含 `'data_sources'`
2. 确保 `label_studio/data_sources/apps.py` 存在且正确配置

### 问题3: 迁移冲突

**原因**：可能有其他迁移依赖问题。

**解决方案**：
```bash
# 查看迁移状态
python label_studio/manage.py showmigrations

# 如果有未应用的迁移，先应用它们
python label_studio/manage.py migrate
```

## 回滚迁移

如果需要回滚迁移：

```bash
python label_studio/manage.py migrate data_sources zero
```

**注意**：这会删除 `data_sources` 表及其所有数据！

## 重新创建迁移

如果需要重新创建迁移文件：

```bash
# 删除现有迁移文件（除了 __init__.py）
rm label_studio/label_studio/data_sources/migrations/0001_initial.py

# 重新创建
python label_studio/manage.py makemigrations data_sources
```

