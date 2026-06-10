import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from core.models import Profile

User = get_user_model()


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def user(db):
    return User.objects.create_user(
        username='testuser',
        email='test@example.com',
        password='testpass123'
    )


@pytest.fixture
def user2(db):
    return User.objects.create_user(
        username='otheruser',
        email='other@example.com',
        password='testpass123'
    )


@pytest.fixture
def auth_client(api_client, user):
    api_client.force_authenticate(user=user)
    return api_client


@pytest.fixture
def auth_client2(api_client, user2):
    api_client.force_authenticate(user=user2)
    return api_client


@pytest.fixture
def profile(user):
    profile, _ = Profile.objects.get_or_create(user=user)
    return profile
