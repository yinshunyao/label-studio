import re
from django.conf import settings
from django.core.exceptions import ValidationError
from django.utils.translation import gettext as _


class PasswordLengthValidator:
    def __init__(self, min_length=settings.AUTH_PASSWORD_MIN_LENGTH, max_length=settings.AUTH_PASSWORD_MAX_LENGTH):
        self.min_length = min_length
        self.max_length = max_length

    def validate(self, password, user=None):
        if len(password) < self.min_length:
            raise ValidationError(
                _('Please enter a password %(min_length)d–%(max_length)d characters in length.'),
                code='password_too_short',
                params={'min_length': self.min_length, 'max_length': self.max_length},
            )
        if len(password) > self.max_length:
            raise ValidationError(
                _('Please enter a password %(min_length)d–%(max_length)d characters in length.'),
                code='password_too_long',
                params={'min_length': self.min_length, 'max_length': self.max_length},
            )

    def get_help_text(self):
        return _('Your password must be between %(min_length)d and %(max_length)d characters.') % {
            'min_length': self.min_length,
            'max_length': self.max_length,
        }


class UsernameValidator:
    """
    用户名验证器：只能包含英文、数字或下划线
    """
    def __init__(self):
        self.pattern = re.compile(r'^[a-zA-Z0-9_]+$')

    def __call__(self, username):
        """Make the validator callable for Django"""
        self.validate(username)

    def validate(self, username, user=None):
        if not username:
            raise ValidationError(_('用户名不能为空'), code='username_empty')
        
        if not self.pattern.match(username):
            raise ValidationError(
                _('用户名只能包含英文、数字或下划线'),
                code='username_invalid',
            )

    def get_help_text(self):
        return _('用户名只能包含英文、数字或下划线')
