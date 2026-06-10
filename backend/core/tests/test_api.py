import io
import pytest
from PIL import Image
from rest_framework import status
from core.models import Post, PostMedia, Like, SavePost


def _image_file(name='test.jpg', size=(100, 100)):
    f = io.BytesIO()
    Image.new('RGB', size).save(f, 'JPEG')
    f.name = name
    f.seek(0)
    return f


class TestPost:
    """Post CRUD and interaction tests."""

    CREATE_URL = '/api/posts/'

    def test_create_post(self, auth_client):
        img = _image_file()
        resp = auth_client.post(self.CREATE_URL, {'files': [img], 'caption': 'Hello world'}, format='multipart')
        assert resp.status_code == status.HTTP_201_CREATED
        assert Post.objects.count() == 1

    def test_create_post_no_file(self, auth_client):
        resp = auth_client.post(self.CREATE_URL, {'caption': 'No file'}, format='multipart')
        assert resp.status_code == status.HTTP_400_BAD_REQUEST

    def test_like_post(self, auth_client, user):
        from core.tests.factories import PostFactory
        post = PostFactory()
        resp = auth_client.post(f'/api/posts/{post.id}/like/')
        assert resp.status_code == status.HTTP_200_OK
        assert resp.json()['liked'] is True
        assert Like.objects.filter(user=user, post=post).exists()

    def test_unlike_post(self, auth_client, user):
        from core.tests.factories import PostFactory
        post = PostFactory()
        Like.objects.create(user=user, post=post)
        resp = auth_client.delete(f'/api/posts/{post.id}/unlike/')
        assert resp.status_code == status.HTTP_200_OK
        assert resp.json()['liked'] is False
        assert not Like.objects.filter(user=user, post=post).exists()

    def test_save_post(self, auth_client, user):
        from core.tests.factories import PostFactory
        post = PostFactory()
        resp = auth_client.post(f'/api/posts/{post.id}/save/')
        assert resp.status_code == status.HTTP_200_OK
        assert SavePost.objects.filter(user=user, post=post).exists()

    def test_unsave_post(self, auth_client, user):
        from core.tests.factories import PostFactory
        post = PostFactory()
        SavePost.objects.create(user=user, post=post)
        resp = auth_client.delete(f'/api/posts/{post.id}/unsave/')
        assert resp.status_code == status.HTTP_200_OK
        assert not SavePost.objects.filter(user=user, post=post).exists()

    def test_delete_own_post(self, auth_client, user):
        from core.tests.factories import PostFactory
        post = PostFactory(user=user)
        resp = auth_client.delete(f'/api/posts/{post.id}/')
        assert resp.status_code == status.HTTP_200_OK
        assert Post.objects.count() == 0

    def test_delete_others_post(self, auth_client):
        from core.tests.factories import PostFactory
        post = PostFactory()
        resp = auth_client.delete(f'/api/posts/{post.id}/')
        assert resp.status_code == status.HTTP_404_NOT_FOUND

    def test_file_validation_rejects_bad_type(self, auth_client):
        f = io.BytesIO(b'not an image')
        f.name = 'test.txt'
        resp = auth_client.post(self.CREATE_URL, {'files': [f], 'caption': 'Bad file'}, format='multipart')
        assert resp.status_code == status.HTTP_400_BAD_REQUEST


class TestStory:
    """Story endpoint tests."""

    def test_create_story(self, auth_client):
        img = _image_file()
        resp = auth_client.post('/api/stories/', {'media': img, 'text': 'My story'}, format='multipart')
        assert resp.status_code == status.HTTP_201_CREATED
        assert resp.json()['text'] == 'My story'

    def test_like_story(self, auth_client, user):
        from core.tests.factories import StoryFactory
        story = StoryFactory()
        resp = auth_client.post(f'/api/stories/{story.id}/like/')
        assert resp.status_code == status.HTTP_200_OK
        assert resp.json()['liked'] is True

    def test_unlike_story(self, auth_client, user):
        from core.tests.factories import StoryFactory
        story = StoryFactory()
        from core.models import StoryLike
        StoryLike.objects.create(user=user, story=story)
        resp = auth_client.delete(f'/api/stories/{story.id}/unlike/')
        assert resp.status_code == status.HTTP_200_OK
        assert resp.json()['liked'] is False

    def test_view_story(self, auth_client, user):
        from core.tests.factories import StoryFactory
        story = StoryFactory()
        resp = auth_client.post(f'/api/stories/{story.id}/view/')
        assert resp.status_code == status.HTTP_200_OK
        assert resp.json()['viewed'] is True

    def test_delete_own_story(self, auth_client, user):
        from core.tests.factories import StoryFactory
        story = StoryFactory(user=user)
        resp = auth_client.delete(f'/api/stories/{story.id}/')
        assert resp.status_code == status.HTTP_200_OK


class TestSearch:
    """Search endpoint tests."""

    def test_search_users(self, auth_client, user):
        resp = auth_client.get('/api/search/users/', {'q': user.username[:3]})
        assert resp.status_code == status.HTTP_200_OK
        usernames = [u['username'] for u in resp.json()['results']]
        assert user.username in usernames

    def test_search_users_no_query(self, auth_client):
        resp = auth_client.get('/api/search/users/')
        assert resp.status_code == status.HTTP_200_OK
        assert resp.json()['results'] == []
