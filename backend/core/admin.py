from django.contrib import admin
from django.utils.html import format_html
from django.utils import timezone

from .models import (
    User, Profile, Follow, Block, Post, PostMedia,
    Like, Comment, CommentLike, SavePost, Story, StoryView,
    StoryLike, Highlight, HighlightItem, DirectConversation,
    DirectMessage, Notification, Hashtag
)


# ─── Inlines ───────────────────────────────────────────────

class PostMediaInline(admin.TabularInline):
    model = PostMedia
    extra = 1
    fields = ['file', 'order', 'media_preview']
    readonly_fields = ['media_preview']

    def media_preview(self, obj):
        if obj.file:
            return format_html('<a href="{}" target="_blank">View</a>', obj.file.url)
        return '-'
    media_preview.short_description = 'Preview'


class HighlightItemInline(admin.TabularInline):
    model = HighlightItem
    extra = 1
    fields = ['story', 'order']
    raw_id_fields = ['story']


class DirectMessageInline(admin.TabularInline):
    model = DirectMessage
    extra = 0
    fields = ['sender', 'text', 'created_at']
    readonly_fields = ['sender', 'text', 'created_at']
    can_delete = False
    max_num = 20

    def has_add_permission(self, request, obj=None):
        return False


# ─── User ──────────────────────────────────────────────────

@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ['username', 'email', 'phone', 'is_verified', 'is_active', 'is_staff', 'last_seen', 'is_online_now']
    list_filter = ['is_verified', 'is_active', 'is_staff', 'date_joined']
    search_fields = ['username', 'email', 'phone']
    readonly_fields = ['last_seen', 'otp', 'otp_expiry', 'date_joined']
    fieldsets = [
        (None, {'fields': ['username', 'email', 'phone', 'password']}),
        ('OTP', {'fields': ['otp', 'otp_expiry', 'is_verified'], 'classes': ['collapse']}),
        ('Online', {'fields': ['last_seen']}),
        ('Permissions', {'fields': ['is_active', 'is_staff', 'is_superuser', 'groups', 'user_permissions']}),
        ('Important dates', {'fields': ['last_login', 'date_joined']}),
    ]

    def is_online_now(self, obj):
        return obj.is_online
    is_online_now.boolean = True
    is_online_now.short_description = 'Online'


# ─── Profile ───────────────────────────────────────────────

@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ['username', 'display_name', 'is_private', 'posts_count', 'followers_count', 'created_at']
    search_fields = ['user__username', 'display_name', 'bio']
    list_filter = ['is_private', 'created_at']
    raw_id_fields = ['user']
    readonly_fields = ['posts_count', 'followers_count', 'following_count']

    def username(self, obj):
        return obj.user.username
    username.admin_order_field = 'user__username'


# ─── Follow ────────────────────────────────────────────────

@admin.register(Follow)
class FollowAdmin(admin.ModelAdmin):
    list_display = ['follower', 'following', 'created_at']
    list_filter = ['created_at']
    search_fields = ['follower__username', 'following__username']
    raw_id_fields = ['follower', 'following']
    date_hierarchy = 'created_at'


# ─── Block ─────────────────────────────────────────────────

@admin.register(Block)
class BlockAdmin(admin.ModelAdmin):
    list_display = ['blocker', 'blocked', 'created_at']
    list_filter = ['created_at']
    search_fields = ['blocker__username', 'blocked__username']
    raw_id_fields = ['blocker', 'blocked']
    date_hierarchy = 'created_at'


# ─── Post ──────────────────────────────────────────────────

@admin.register(Post)
class PostAdmin(admin.ModelAdmin):
    list_display = ['id', 'username', 'caption_preview', 'media_count', 'get_likes_count', 'get_comments_count', 'is_carousel', 'created_at']
    list_filter = ['is_carousel', 'created_at']
    search_fields = ['caption', 'user__username']
    raw_id_fields = ['user']
    date_hierarchy = 'created_at'
    inlines = [PostMediaInline]

    def username(self, obj):
        return obj.user.username
    username.admin_order_field = 'user__username'

    def caption_preview(self, obj):
        return obj.caption[:80] + '...' if len(obj.caption) > 80 else obj.caption
    caption_preview.short_description = 'Caption'

    def media_count(self, obj):
        return obj.media.count()
    media_count.short_description = 'Media'

    def get_likes_count(self, obj):
        return obj.likes.count()
    get_likes_count.short_description = 'Likes'

    def get_comments_count(self, obj):
        return obj.comments.count()
    get_comments_count.short_description = 'Comments'


# ─── PostMedia ─────────────────────────────────────────────

@admin.register(PostMedia)
class PostMediaAdmin(admin.ModelAdmin):
    list_display = ['id', 'post_link', 'order', 'file_type']
    list_filter = ['order']
    raw_id_fields = ['post']

    def post_link(self, obj):
        return format_html('<a href="/admin/core/post/{}/">Post #{}</a>', obj.post_id, obj.post_id)
    post_link.short_description = 'Post'

    def file_type(self, obj):
        if obj.file.name.lower().endswith(('jpg', 'jpeg', 'png', 'gif', 'webp')):
            return 'Image'
        return 'Video'
    file_type.short_description = 'Type'


# ─── Like ──────────────────────────────────────────────────

@admin.register(Like)
class LikeAdmin(admin.ModelAdmin):
    list_display = ['user', 'post_link', 'created_at']
    list_filter = ['created_at']
    search_fields = ['user__username']
    raw_id_fields = ['user', 'post']
    date_hierarchy = 'created_at'

    def post_link(self, obj):
        return format_html('<a href="/admin/core/post/{}/">Post #{}</a>', obj.post_id, obj.post_id)
    post_link.short_description = 'Post'


# ─── Comment ───────────────────────────────────────────────

@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ['id', 'username', 'post_link', 'text_preview', 'has_parent', 'created_at']
    list_filter = ['created_at']
    search_fields = ['text', 'user__username']
    raw_id_fields = ['user', 'post', 'parent']
    date_hierarchy = 'created_at'

    def username(self, obj):
        return obj.user.username
    username.admin_order_field = 'user__username'

    def post_link(self, obj):
        return format_html('<a href="/admin/core/post/{}/">Post #{}</a>', obj.post_id, obj.post_id)
    post_link.short_description = 'Post'

    def text_preview(self, obj):
        return obj.text[:80] + '...' if len(obj.text) > 80 else obj.text
    text_preview.short_description = 'Text'

    def has_parent(self, obj):
        return obj.parent_id is not None
    has_parent.boolean = True
    has_parent.short_description = 'Reply'


# ─── CommentLike ───────────────────────────────────────────

@admin.register(CommentLike)
class CommentLikeAdmin(admin.ModelAdmin):
    list_display = ['user', 'comment_link', 'created_at']
    list_filter = ['created_at']
    raw_id_fields = ['user', 'comment']
    date_hierarchy = 'created_at'

    def comment_link(self, obj):
        return format_html('<a href="/admin/core/comment/{}/">Comment #{}</a>', obj.comment_id, obj.comment_id)
    comment_link.short_description = 'Comment'


# ─── SavePost ──────────────────────────────────────────────

@admin.register(SavePost)
class SavePostAdmin(admin.ModelAdmin):
    list_display = ['user', 'post_link', 'created_at']
    list_filter = ['created_at']
    search_fields = ['user__username']
    raw_id_fields = ['user', 'post']
    date_hierarchy = 'created_at'

    def post_link(self, obj):
        return format_html('<a href="/admin/core/post/{}/">Post #{}</a>', obj.post_id, obj.post_id)
    post_link.short_description = 'Post'


# ─── Story ─────────────────────────────────────────────────

@admin.register(Story)
class StoryAdmin(admin.ModelAdmin):
    list_display = ['id', 'username', 'text_preview', 'get_views_count', 'get_likes_count', 'is_expired', 'created_at', 'expires_at']
    list_filter = ['created_at', 'expires_at']
    search_fields = ['text', 'user__username']
    raw_id_fields = ['user']
    date_hierarchy = 'created_at'
    actions = ['expire_selected']

    def username(self, obj):
        return obj.user.username
    username.admin_order_field = 'user__username'

    def text_preview(self, obj):
        return obj.text[:60] + '...' if len(obj.text) > 60 else obj.text or '-'
    text_preview.short_description = 'Text'

    def is_expired(self, obj):
        return obj.is_expired()
    is_expired.boolean = True
    is_expired.short_description = 'Expired'

    def get_views_count(self, obj):
        return obj.views.count()
    get_views_count.short_description = 'Views'

    def get_likes_count(self, obj):
        return obj.likes.count()
    get_likes_count.short_description = 'Likes'

    @admin.action(description='Force expire selected stories')
    def expire_selected(self, request, queryset):
        updated = queryset.update(expires_at=timezone.now())
        self.message_user(request, f'{updated} story(ies) expired.')


# ─── StoryView ─────────────────────────────────────────────

@admin.register(StoryView)
class StoryViewAdmin(admin.ModelAdmin):
    list_display = ['user', 'story_link', 'created_at']
    list_filter = ['created_at']
    raw_id_fields = ['story', 'user']
    date_hierarchy = 'created_at'

    def story_link(self, obj):
        return format_html('<a href="/admin/core/story/{}/">Story #{}</a>', obj.story_id, obj.story_id)
    story_link.short_description = 'Story'


# ─── StoryLike ─────────────────────────────────────────────

@admin.register(StoryLike)
class StoryLikeAdmin(admin.ModelAdmin):
    list_display = ['user', 'story_link', 'created_at']
    list_filter = ['created_at']
    raw_id_fields = ['story', 'user']
    date_hierarchy = 'created_at'

    def story_link(self, obj):
        return format_html('<a href="/admin/core/story/{}/">Story #{}</a>', obj.story_id, obj.story_id)
    story_link.short_description = 'Story'


# ─── Highlight ─────────────────────────────────────────────

@admin.register(Highlight)
class HighlightAdmin(admin.ModelAdmin):
    list_display = ['title', 'username', 'stories_count', 'created_at']
    list_filter = ['created_at']
    search_fields = ['title', 'user__username']
    raw_id_fields = ['user']
    date_hierarchy = 'created_at'
    inlines = [HighlightItemInline]

    def username(self, obj):
        return obj.user.username
    username.admin_order_field = 'user__username'

    def stories_count(self, obj):
        return obj.items.count()
    stories_count.short_description = 'Stories'


# ─── HighlightItem ─────────────────────────────────────────

@admin.register(HighlightItem)
class HighlightItemAdmin(admin.ModelAdmin):
    list_display = ['highlight_link', 'story_link', 'order', 'created_at']
    list_filter = ['order']
    raw_id_fields = ['highlight', 'story']

    def highlight_link(self, obj):
        return format_html('<a href="/admin/core/highlight/{}/">{}</a>', obj.highlight_id, obj.highlight.title[:30] if obj.highlight.title else f'#{obj.highlight_id}')
    highlight_link.short_description = 'Highlight'

    def story_link(self, obj):
        return format_html('<a href="/admin/core/story/{}/">Story #{}</a>', obj.story_id, obj.story_id)
    story_link.short_description = 'Story'


# ─── DirectConversation ────────────────────────────────────

@admin.register(DirectConversation)
class DirectConversationAdmin(admin.ModelAdmin):
    list_display = ['id', 'participants_list', 'is_group', 'group_name', 'messages_count', 'created_at', 'updated_at']
    list_filter = ['is_group', 'created_at']
    search_fields = ['group_name']
    filter_horizontal = ['participants']
    date_hierarchy = 'created_at'
    inlines = [DirectMessageInline]

    def participants_list(self, obj):
        return ', '.join(u.username for u in obj.participants.all()[:5])
    participants_list.short_description = 'Participants'

    def messages_count(self, obj):
        return obj.messages.count()
    messages_count.short_description = 'Messages'


# ─── DirectMessage ─────────────────────────────────────────

@admin.register(DirectMessage)
class DirectMessageAdmin(admin.ModelAdmin):
    list_display = ['id', 'conversation_link', 'sender', 'text_preview', 'has_media', 'created_at']
    list_filter = ['created_at']
    search_fields = ['text', 'sender__username']
    raw_id_fields = ['conversation', 'sender', 'reply_to']
    filter_horizontal = ['seen_by']
    date_hierarchy = 'created_at'

    def conversation_link(self, obj):
        return format_html('<a href="/admin/core/directconversation/{}/">Conv #{}</a>', obj.conversation_id, obj.conversation_id)
    conversation_link.short_description = 'Conversation'

    def text_preview(self, obj):
        return obj.text[:80] + '...' if len(obj.text) > 80 else obj.text or '-'
    text_preview.short_description = 'Text'

    def has_media(self, obj):
        return bool(obj.media)
    has_media.boolean = True
    has_media.short_description = 'Media'


# ─── Notification ──────────────────────────────────────────

@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ['id', 'recipient', 'actor', 'verb', 'post_link', 'read', 'created_at']
    list_filter = ['verb', 'read', 'created_at']
    search_fields = ['recipient__username', 'actor__username']
    raw_id_fields = ['recipient', 'actor', 'post', 'comment']
    date_hierarchy = 'created_at'
    actions = ['mark_as_read', 'mark_as_unread']

    def post_link(self, obj):
        if obj.post_id:
            return format_html('<a href="/admin/core/post/{}/">Post #{}</a>', obj.post_id, obj.post_id)
        return '-'
    post_link.short_description = 'Post'

    @admin.action(description='Mark selected as read')
    def mark_as_read(self, request, queryset):
        updated = queryset.update(read=True)
        self.message_user(request, f'{updated} notification(s) marked as read.')

    @admin.action(description='Mark selected as unread')
    def mark_as_unread(self, request, queryset):
        updated = queryset.update(read=False)
        self.message_user(request, f'{updated} notification(s) marked as unread.')


# ─── Hashtag ───────────────────────────────────────────────

@admin.register(Hashtag)
class HashtagAdmin(admin.ModelAdmin):
    list_display = ['name', 'posts_count', 'created_at']
    search_fields = ['name']
    list_filter = ['created_at']
    filter_horizontal = ['posts']
    date_hierarchy = 'created_at'

    def posts_count(self, obj):
        return obj.posts.count()
    posts_count.short_description = 'Posts'
