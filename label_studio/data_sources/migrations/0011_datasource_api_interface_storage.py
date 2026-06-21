# Generated manually for api_interface storage type (choice-only, no schema change)

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('data_sources', '0010_datasource_data_structure'),
    ]

    operations = [
        migrations.AlterField(
            model_name='datasource',
            name='storage_type',
            field=models.CharField(
                choices=[
                    ('local', '服务器文件存储'),
                    ('minio', 'MinIO 对象存储'),
                    ('sftp', 'SFTP'),
                    ('ftp', 'FTP'),
                    ('client', '客户端上传'),
                    ('governance_platform', '数据治理平台'),
                    ('api_interface', '数据接口接入'),
                ],
                help_text='存储类型',
                max_length=50,
                verbose_name='存储类型',
            ),
        ),
    ]
