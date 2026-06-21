from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('model_services', '0003_modelservice_shared_lifecycle'),
    ]

    operations = [
        migrations.AddField(
            model_name='modelservice',
            name='startup_phase',
            field=models.CharField(blank=True, default='', max_length=32, verbose_name='startup_phase'),
        ),
        migrations.AddField(
            model_name='modelservice',
            name='startup_message',
            field=models.TextField(blank=True, null=True, verbose_name='startup_message'),
        ),
    ]
