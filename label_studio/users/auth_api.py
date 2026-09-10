"""JSON login / logout for the SPA (session cookie, same origin)."""
from django.contrib import auth
from drf_spectacular.utils import extend_schema
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from users.forms import LoginForm
from users.functions.common import establish_web_session


class AuthLoginAPI(APIView):
    authentication_classes = []
    permission_classes = (AllowAny,)
    parser_classes = (JSONParser,)

    @extend_schema(
        tags=['Auth'],
        summary='SPA JSON login',
        request={
            'type': 'object',
            'properties': {
                'username': {'type': 'string'},
                'email': {'type': 'string'},
                'password': {'type': 'string'},
                'persist_session': {'type': 'boolean'},
            },
        },
    )
    def post(self, request, *args, **kwargs):
        username = (request.data.get('username') or request.data.get('email') or '').strip()
        password = request.data.get('password') or ''
        persist_session = request.data.get('persist_session', True)
        form = LoginForm(
            data={
                'email': username,
                'password': password,
                'persist_session': persist_session,
            }
        )
        if not form.is_valid():
            errors = list(form.non_field_errors()) or ['登录失败']
            return Response({'detail': str(errors[0])}, status=400)
        establish_web_session(request, form.cleaned_data['user'], persist_session=form.cleaned_data['persist_session'])
        return Response({'ok': True})


class AuthLogoutAPI(APIView):
    authentication_classes = []
    permission_classes = (AllowAny,)
    parser_classes = (JSONParser,)

    @extend_schema(tags=['Auth'], summary='SPA JSON logout')
    def post(self, request, *args, **kwargs):
        auth.logout(request)
        return Response({'ok': True})
