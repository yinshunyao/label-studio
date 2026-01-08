# Generated migration for data_source_files table and data_count field

from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('data_sources', '0002_datasource_group_datasource_is_enabled_and_more'),
    ]

    operations = [
        # Add data_count field to DataSource
        migrations.AddField(
            model_name='datasource',
            name='data_count',
            field=models.IntegerField(default=0, help_text='数据源文件数量（文件类数据源）', verbose_name='数据量'),
        ),
        # Create DataSourceFile model
        migrations.CreateModel(
            name='DataSourceFile',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('file_type', models.CharField(help_text='文件类型（扩展名）', max_length=50, verbose_name='文件类型')),
                ('relative_path', models.CharField(help_text='文件相对路径', max_length=1000, verbose_name='相对路径')),
                ('created_at', models.DateTimeField(auto_now_add=True, help_text='创建时间', verbose_name='创建时间')),
                ('updated_at', models.DateTimeField(auto_now=True, help_text='更新时间', verbose_name='更新时间')),
                ('data_source', models.ForeignKey(help_text='所属数据源', on_delete=django.db.models.deletion.CASCADE, related_name='files', to='data_sources.datasource')),
            ],
            options={
                'verbose_name': '数据源文件',
                'verbose_name_plural': '数据源文件',
                'db_table': 'data_source_files',
                'ordering': ['-created_at'],
            },
        ),
        # Add indexes
        migrations.AddIndex(
            model_name='datasourcefile',
            index=models.Index(fields=['data_source', 'file_type'], name='data_sourc_data_s_2a3b4d_idx'),
        ),
        migrations.AddIndex(
            model_name='datasourcefile',
            index=models.Index(fields=['data_source', 'relative_path'], name='data_sourc_data_s_3c4d5e_idx'),
        ),
        # Add unique constraint
        migrations.AlterUniqueTogether(
            name='datasourcefile',
            unique_together={('data_source', 'relative_path')},
        ),
    ]

