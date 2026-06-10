import django_filters

from .models import User, Post, Story, DirectConversation, Notification


class UserFilter(django_filters.FilterSet):
    q = django_filters.CharFilter(method='search_users')

    class Meta:
        model = User
        fields = ['q']

    def search_users(self, queryset, name, value):
        from django.db.models import Q
        return queryset.filter(
            Q(username__icontains=value) |
            Q(profile__display_name__icontains=value)
        ).distinct()


class PostFilter(django_filters.FilterSet):
    q = django_filters.CharFilter(field_name='caption', lookup_expr='icontains')
    username = django_filters.CharFilter(field_name='user__username', lookup_expr='exact')
    hashtag = django_filters.CharFilter(method='filter_by_hashtag')
    since = django_filters.DateTimeFilter(field_name='created_at', lookup_expr='gte')
    until = django_filters.DateTimeFilter(field_name='created_at', lookup_expr='lte')

    class Meta:
        model = Post
        fields = ['q', 'username', 'hashtag', 'since', 'until', 'is_carousel']

    def filter_by_hashtag(self, queryset, name, value):
        return queryset.filter(hashtags__name__iexact=value.lstrip('#'))


class StoryFilter(django_filters.FilterSet):
    username = django_filters.CharFilter(field_name='user__username', lookup_expr='exact')
    active = django_filters.BooleanFilter(method='filter_active')

    class Meta:
        model = Story
        fields = ['username']

    def filter_active(self, queryset, name, value):
        from django.utils import timezone
        if value:
            return queryset.filter(expires_at__gt=timezone.now())
        return queryset.filter(expires_at__lte=timezone.now())


class NotificationFilter(django_filters.FilterSet):
    verb = django_filters.ChoiceFilter(choices=Notification.VERB_CHOICES)
    read = django_filters.BooleanFilter()

    class Meta:
        model = Notification
        fields = ['verb', 'read']
