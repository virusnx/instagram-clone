from django.db.models import Q
from rest_framework.permissions import BasePermission

from .models import Block, Follow


class IsOwnerOrReadOnly(BasePermission):
    """Allow read-only to everyone, but write only to the owner."""

    def has_object_permission(self, request, view, obj):
        if request.method in ('GET', 'HEAD', 'OPTIONS'):
            return True
        user_field = getattr(view, 'owner_field', 'user')
        return getattr(obj, user_field, None) == request.user


class IsNotBlocked(BasePermission):
    """Check that the requesting user is not blocked by the target user.
    Requires view to have a `get_target_user` method or `target_user` kwarg.
    """

    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return True
        target = None
        if hasattr(view, 'get_target_user'):
            target = view.get_target_user()
        elif 'username' in view.kwargs:
            from django.contrib.auth import get_user_model
            User = get_user_model()
            try:
                target = User.objects.get(username=view.kwargs['username'])
            except User.DoesNotExist:
                return True
        if target:
            return not Block.objects.filter(
                Q(blocker=request.user, blocked=target) |
                Q(blocker=target, blocked=request.user)
            ).exists()
        return True


class IsNotPrivate(BasePermission):
    """Allow access only if the profile is not private or the user follows."""

    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return True
        if not hasattr(view, 'get_profile_user'):
            return True
        target = view.get_profile_user()
        if target == request.user:
            return True
        if target and hasattr(target, 'profile') and target.profile.is_private:
            return Follow.objects.filter(follower=request.user, following=target).exists()
        return True
