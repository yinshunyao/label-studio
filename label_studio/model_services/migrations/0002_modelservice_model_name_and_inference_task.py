from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('model_services', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='modelservice',
            name='inference_task',
            field=models.CharField(blank=True, max_length=64, null=True, verbose_name='inference_task'),
        ),
        migrations.AddField(
            model_name='modelservice',
            name='model_name',
            field=models.CharField(blank=True, max_length=128, null=True, verbose_name='model_name'),
        ),
    ]

