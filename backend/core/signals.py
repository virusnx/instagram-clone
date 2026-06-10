import os

from django.db.models.signals import post_save, post_delete, pre_save
from django.dispatch import receiver

from .models import User, Profile, Post, PostMedia, Story, DirectMessage
from .utils import extract_hashtags


@receiver(post_save, sender=User)
def create_user_profile(sender, instance, created, **kwargs):
    """Automatically create a Profile when a new User is registered."""
    if created:
        Profile.objects.get_or_create(user=instance)


@receiver(pre_save, sender=Story)
def set_story_expiry(sender, instance, **kwargs):
    """Ensure Story.expires_at is set before saving."""
    from django.utils import timezone
    from datetime import timedelta
    if not instance.expires_at:
        instance.expires_at = timezone.now() + timedelta(hours=24)


@receiver(post_save, sender=Post)
def extract_post_hashtags(sender, instance, created, **kwargs):
    """Extract and associate hashtags when caption changes."""
    if not created:
        try:
            old = Post.objects.get(pk=instance.pk)
            if old.caption == instance.caption:
                return
        except Post.DoesNotExist:
            return
    from .models import Hashtag
    instance.hashtags.clear()
    for tag_name in extract_hashtags(instance.caption):
        tag, _ = Hashtag.objects.get_or_create(name=tag_name.lower())
        tag.posts.add(instance)


def _delete_file_if_exists(file_field):
    """Helper to delete a file from storage if it exists."""
    if file_field and os.path.isfile(file_field.path):
        os.remove(file_field.path)


@receiver(post_delete, sender=PostMedia)
def delete_postmedia_file(sender, instance, **kwargs):
    """Delete the media file from disk when a PostMedia is deleted."""
    _delete_file_if_exists(instance.file)


@receiver(post_delete, sender=Story)
def delete_story_file(sender, instance, **kwargs):
    """Delete the story media file from disk when a Story is deleted."""
    _delete_file_if_exists(instance.media)


@receiver(post_delete, sender=DirectMessage)
def delete_dm_file(sender, instance, **kwargs):
    """Delete the DM media file from disk when a DirectMessage is deleted."""
    _delete_file_if_exists(instance.media)


@receiver(post_delete, sender=Profile)
def delete_avatar_file(sender, instance, **kwargs):
    """Delete the avatar file from disk when a Profile is deleted."""
    _delete_file_if_exists(instance.profile_picture)
