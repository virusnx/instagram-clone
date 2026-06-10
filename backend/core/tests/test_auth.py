import pytest
from rest_framework import status
from core.models import Follow, Block, Notification


class TestAuth:
    """Authentication endpoint tests."""

    REGISTER_URL = '/api/auth/register/'
    LOGIN_URL = '/api/auth/login/'
    HEALTH_URL = '/api/auth/health/'

    def test_health_check(self, api_client):
        resp = api_client.get(self.HEALTH_URL)
        assert resp.status_code == status.HTTP_200_OK
        assert resp.json()['status'] == 'ok'

    def test_register_success(self, api_client, db):
        data = {'username': 'newuser', 'email': 'new@example.com', 'password': 'strongpass1'}
        resp = api_client.post(self.REGISTER_URL, data)
        assert resp.status_code == status.HTTP_201_CREATED
        assert 'access' in resp.json()
        assert resp.json()['user']['username'] == 'newuser'

    def test_register_duplicate_username(self, api_client, user):
        data = {'username': user.username, 'email': 'other@example.com', 'password': 'strongpass1'}
        resp = api_client.post(self.REGISTER_URL, data)
        assert resp.status_code == status.HTTP_400_BAD_REQUEST

    def test_login_with_username(self, api_client, user):
        data = {'identifier': user.username, 'password': 'testpass123'}
        resp = api_client.post(self.LOGIN_URL, data)
        assert resp.status_code == status.HTTP_200_OK
        assert 'access' in resp.json()

    def test_login_with_email(self, api_client, user):
        data = {'identifier': user.email, 'password': 'testpass123'}
        resp = api_client.post(self.LOGIN_URL, data)
        assert resp.status_code == status.HTTP_200_OK
        assert 'access' in resp.json()

    def test_login_invalid(self, api_client, db):
        data = {'identifier': 'nonexistent', 'password': 'wrong'}
        resp = api_client.post(self.LOGIN_URL, data)
        assert resp.status_code == status.HTTP_400_BAD_REQUEST


class TestProfile:
    """Profile endpoint tests."""

    PROFILE_URL = '/api/profiles/me/'

    def test_get_own_profile(self, auth_client, user):
        resp = auth_client.get(self.PROFILE_URL)
        assert resp.status_code == status.HTTP_200_OK
        assert resp.json()['username'] == user.username

    def test_profile_unauthenticated(self, api_client):
        resp = api_client.get(self.PROFILE_URL)
        assert resp.status_code == status.HTTP_401_UNAUTHORIZED


class TestSocial:
    """Follow/block endpoint tests."""

    def test_follow_user(self, auth_client, user2):
        resp = auth_client.post(f'/api/follow/{user2.username}/')
        assert resp.status_code == status.HTTP_200_OK
        assert Follow.objects.filter(follower=auth_client.handler._force_user, following=user2).exists()

    def test_follow_self(self, auth_client, user):
        resp = auth_client.post(f'/api/follow/{user.username}/')
        assert resp.status_code == status.HTTP_400_BAD_REQUEST

    def test_unfollow_user(self, auth_client, user2):
        auth_client.post(f'/api/follow/{user2.username}/')
        resp = auth_client.delete(f'/api/unfollow/{user2.username}/')
        assert resp.status_code == status.HTTP_200_OK
        assert not Follow.objects.filter(follower=auth_client.handler._force_user, following=user2).exists()

    def test_block_user(self, auth_client, user2):
        resp = auth_client.post(f'/api/block/{user2.username}/')
        assert resp.status_code == status.HTTP_200_OK
        assert Block.objects.filter(blocker=auth_client.handler._force_user, blocked=user2).exists()

    def test_block_removes_follow(self, auth_client, user2):
        auth_client.post(f'/api/follow/{user2.username}/')
        auth_client.post(f'/api/block/{user2.username}/')
        assert not Follow.objects.filter(
            follower=auth_client.handler._force_user, following=user2
        ).exists()
