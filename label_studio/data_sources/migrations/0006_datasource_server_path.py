# Generated migration for adding server_path field to DataSource model

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('data_sources', '0005_rename_data_sourc_data_s_2a3b4d_idx_data_source_data_so_212e3a_idx_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='datasource',
            name='server_path',
            field=models.CharField(
                blank=True,
                help_text='服务器路径，采用标准本地文件格式存储（local-storage://{path}）',
                max_length=1000,
                null=True,
                verbose_name='服务器路径'
            ),
        ),
    ]
