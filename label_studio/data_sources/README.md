# 数据源管理模块

## 功能概述

数据源管理模块提供了统一的数据源配置和管理功能，支持多种存储类型的连接配置，包括：

- 服务器文件存储
- MinIO 对象存储
- AWS S3
- 阿里云 OSS
- 腾讯云 COS
- SFTP
- FTP
- WebDAV
- MySQL
- PostgreSQL
- 客户端上传

## 主要功能

1. **数据源CRUD操作**
   - 创建、编辑、查看、删除数据源
   - 支持数据源基本信息配置
   - 支持数据源分类管理

2. **4步向导式配置**
   - 步骤1：基本信息（名称、编号、描述、分类）
   - 步骤2：存储类型选择
   - 步骤3：连接配置（根据存储类型动态显示）
   - 步骤4：数据集预览与确认

3. **连接测试**
   - 单个数据源连接测试
   - 批量数据源连接测试
   - 实时显示连接状态

4. **文件预览**
   - 预览数据源中的文件列表
   - 显示文件信息（名称、类型、大小、修改时间）

5. **安全特性**
   - 敏感信息（密码、密钥）加密存储
   - 使用Fernet对称加密

## 安装和配置

### 1. 数据库迁移

运行以下命令创建数据表：

```bash
python manage.py makemigrations data_sources
python manage.py migrate data_sources
```

### 2. 环境变量配置

在 `settings.py` 或环境变量中配置加密密钥：

```python
DATA_SOURCE_ENCRYPTION_KEY = 'your-32-byte-base64-encoded-key'
```

生成密钥的方法：

```python
from cryptography.fernet import Fernet
key = Fernet.generate_key()
print(key.decode())  # 复制这个值到配置中
```

### 3. 依赖库安装

根据使用的存储类型，可能需要安装以下库：

```bash
# MinIO
pip install minio

# SFTP
pip install paramiko

# 加密支持（通常已包含）
pip install cryptography
```

## API端点

- `GET /api/data-sources/sources/` - 获取数据源列表
- `POST /api/data-sources/sources/` - 创建数据源
- `GET /api/data-sources/sources/:id/` - 获取数据源详情
- `PATCH /api/data-sources/sources/:id/` - 更新数据源
- `DELETE /api/data-sources/sources/:id/` - 删除数据源
- `POST /api/data-sources/sources/:id/test_connection/` - 测试连接
- `GET /api/data-sources/sources/:id/preview_files/` - 预览文件
- `POST /api/data-sources/sources/batch_test_connection/` - 批量测试连接
- `DELETE /api/data-sources/sources/batch_delete/` - 批量删除

## 前端页面

访问路径：`/data-sources`

页面功能：
- 数据源列表展示（卡片形式）
- 新建数据源按钮
- 编辑、删除数据源
- 测试连接
- 批量操作

## 使用说明

### 创建数据源

1. 点击"新建数据源"按钮
2. 按照4步向导完成配置：
   - 填写基本信息
   - 选择存储类型
   - 配置连接信息
   - 预览并确认
3. 点击"确认并创建"

### 编辑数据源

1. 在数据源卡片中点击"编辑"按钮
2. 在弹出窗口中修改配置
3. 保存更改

### 测试连接

1. 在数据源卡片中点击"测试连接"按钮
2. 或选择多个数据源后点击顶部的"测试连接"按钮进行批量测试

## 注意事项

1. **加密密钥安全**：生产环境必须设置 `DATA_SOURCE_ENCRYPTION_KEY`，不要使用默认生成的密钥
2. **权限控制**：数据源管理需要相应的权限，确保用户有访问权限
3. **存储类型支持**：某些存储类型可能需要额外的配置或依赖库
4. **文件预览限制**：文件预览默认只显示前100条，可通过API参数调整

## 开发说明

### 添加新的存储类型

1. 在 `models.py` 的 `StorageType` 中添加新类型
2. 在 `utils.py` 中实现 `test_*_storage` 和 `list_*_files` 函数
3. 在前端 `Step3Connection.jsx` 的 `getConnectionFields` 中添加字段配置
4. 在 `Step2StorageType.jsx` 的 `STORAGE_TYPES` 中添加类型信息

### 扩展功能

- 数据集生成功能
- 数据源使用统计
- 连接历史记录
- 自动同步功能

