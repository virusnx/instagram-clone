from django.contrib.auth import get_user_model
from rest_framework import serializers
from .models import (
    Profile, Post, PostMedia, Like, Comment, CommentLike,
    SavePost, Story, StoryView, StoryLike, Highlight,
    HighlightItem, DirectConversation, DirectMessage,
    Notification, Hashtag, Follow
)

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    profile_picture = serializers.SerializerMethodField()
    is_online = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'phone', 'is_verified', 'profile_picture', 'is_online', 'last_seen']

    def get_profile_picture(self, obj):
        request = self.context.get('request')
        if hasattr(obj, 'profile') and obj.profile and obj.profile.profile_picture:
            if request:
                return request.build_absolute_uri(obj.profile.profile_picture.url)
            return obj.profile.profile_picture.url
        return None


class SimpleUserSerializer(serializers.ModelSerializer):
    profile_picture = serializers.SerializerMethodField()
    display_name = serializers.CharField(source='profile.display_name', read_only=True)
    is_following = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'profile_picture', 'display_name', 'is_following']

    def get_profile_picture(self, obj):
        request = self.context.get('request')
        if hasattr(obj, 'profile') and obj.profile and obj.profile.profile_picture:
            if request:
                return request.build_absolute_uri(obj.profile.profile_picture.url)
            return obj.profile.profile_picture.url
        return None

    def get_is_following(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated and request.user != obj:
            return Follow.objects.filter(
                follower=request.user, following=obj
            ).exists()
        return False


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=6)

    def validate_username(self, value):
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("Username already taken")
        return value

    def validate_email(self, value):
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("Email already registered")
        return value

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=validated_data['password']
        )
        Profile.objects.get_or_create(user=user)
        return user


class RequestOTPSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False)
    phone = serializers.CharField(required=False)

    def validate(self, data):
        if not data.get('email') and not data.get('phone'):
            raise serializers.ValidationError("Email or phone is required")
        return data


class VerifyOTPSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False)
    phone = serializers.CharField(required=False)
    otp = serializers.CharField(max_length=6, min_length=6)

    def validate(self, data):
        if not data.get('email') and not data.get('phone'):
            raise serializers.ValidationError("Email or phone is required")
        return data


class PasswordLoginSerializer(serializers.Serializer):
    identifier = serializers.CharField()
    password = serializers.CharField()

    def validate(self, data):
        from django.contrib.auth import authenticate
        user = authenticate(username=data['identifier'], password=data['password'])
        if not user:
            email_user = User.objects.filter(email=data['identifier']).first()
            if email_user:
                user = authenticate(username=email_user.username, password=data['password'])
        if not user:
            raise serializers.ValidationError("Invalid credentials")
        data['user'] = user
        return data


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        if not User.objects.filter(email=value).exists():
            raise serializers.ValidationError("No account found with this email")
        return value


class ResetPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.CharField(max_length=6, min_length=6)
    new_password = serializers.CharField(min_length=6)


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField()
    new_password = serializers.CharField(min_length=6)


class ProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    is_verified = serializers.BooleanField(source='user.is_verified', read_only=True)
    profile_picture = serializers.SerializerMethodField()
    posts_count = serializers.IntegerField(read_only=True)
    followers_count = serializers.IntegerField(read_only=True)
    following_count = serializers.IntegerField(read_only=True)
    is_following = serializers.SerializerMethodField()
    is_blocked = serializers.SerializerMethodField()

    class Meta:
        model = Profile
        fields = [
            'id', 'username', 'email', 'display_name', 'bio', 'website',
            'profile_picture', 'is_private', 'is_verified',
            'posts_count', 'followers_count', 'following_count',
            'is_following', 'is_blocked', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']

    def get_profile_picture(self, obj):
        request = self.context.get('request')
        if obj.profile_picture:
            if request:
                return request.build_absolute_uri(obj.profile_picture.url)
            return obj.profile_picture.url
        return None

    def get_is_following(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return Follow.objects.filter(
                follower=request.user, following=obj.user
            ).exists()
        return False

    def get_is_blocked(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.user.blocks_received.filter(blocker=request.user).exists() or \
                   obj.user.blocks_sent.filter(blocked=request.user).exists()
        return False


class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ['display_name', 'bio', 'website', 'profile_picture', 'is_private']


class PostMediaSerializer(serializers.ModelSerializer):
    class Meta:
        model = PostMedia
        fields = ['id', 'file', 'order']


class SimpleCommentSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    is_liked = serializers.SerializerMethodField()
    likes_count = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = ['id', 'user', 'text', 'is_liked', 'likes_count', 'created_at']

    def get_is_liked(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.likes.filter(user=request.user).exists()
        return False

    def get_likes_count(self, obj):
        return obj.likes.count()


class CommentSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    replies = serializers.SerializerMethodField()
    replies_count = serializers.SerializerMethodField()
    is_liked = serializers.SerializerMethodField()
    likes_count = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = ['id', 'user', 'post', 'parent', 'text', 'replies', 'replies_count', 'is_liked', 'likes_count', 'created_at']
        read_only_fields = ['id', 'user', 'post', 'created_at']

    def validate_text(self, value):
        if not value.strip():
            raise serializers.ValidationError("Comment text cannot be empty")
        return value.strip()

    def get_is_liked(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.likes.filter(user=request.user).exists()
        return False

    def get_likes_count(self, obj):
        return obj.likes.count()

    def get_replies_count(self, obj):
        return obj.replies.count()

    def get_replies(self, obj):
        replies = obj.replies.select_related('user__profile').all()
        return SimpleCommentSerializer(replies, many=True, context=self.context).data


class PostSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    media = PostMediaSerializer(many=True, read_only=True)
    is_liked = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()
    likes_count = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()

    class Meta:
        model = Post
        fields = [
            'id', 'user', 'caption', 'media', 'is_carousel', 'location',
            'is_liked', 'is_saved', 'likes_count', 'comments_count',
            'created_at'
        ]
        read_only_fields = ['id', 'user', 'created_at']

    def _annotated_or(self, obj, attr, fallback):
        val = getattr(obj, attr, None)
        if val is not None:
            return val
        return fallback()

    def get_is_liked(self, obj):
        return self._annotated_or(obj, '_is_liked', lambda: (
            self.context['request'].user.is_authenticated and
            obj.likes.filter(user=self.context['request'].user).exists()
        ) if self.context.get('request') else False)

    def get_is_saved(self, obj):
        return self._annotated_or(obj, '_is_saved', lambda: (
            self.context['request'].user.is_authenticated and
            obj.saved_by.filter(user=self.context['request'].user).exists()
        ) if self.context.get('request') else False)

    def get_likes_count(self, obj):
        return self._annotated_or(obj, '_likes_count', lambda: obj.likes.count())

    def get_comments_count(self, obj):
        return self._annotated_or(obj, '_comments_count', lambda: obj.comments.count())


class PostCreateSerializer(serializers.ModelSerializer):
    files = serializers.ListField(
        child=serializers.FileField(), write_only=True, max_length=10
    )

    class Meta:
        model = Post
        fields = ['caption', 'location', 'files', 'is_carousel']

    def validate_files(self, value):
        if len(value) < 1:
            raise serializers.ValidationError("At least one file is required")

        allowed_images = ('image/jpeg', 'image/png', 'image/gif', 'image/webp')
        allowed_videos = ('video/mp4', 'video/quicktime', 'video/webm')
        max_size = 50 * 1024 * 1024

        for f in value:
            ct = getattr(f, 'content_type', '')
            if ct and ct not in allowed_images + allowed_videos:
                raise serializers.ValidationError(f"Unsupported file type: {ct}")
            if f.size > max_size:
                raise serializers.ValidationError(f"File too large (max 50MB): {f.name}")

        return value

    def create(self, validated_data):
        files = validated_data.pop('files')
        post = Post.objects.create(**validated_data, user=self.context['request'].user)
        for idx, file in enumerate(files):
            PostMedia.objects.create(post=post, file=file, order=idx)
        from .utils import extract_hashtags
        tags = extract_hashtags(post.caption)
        for tag_name in tags:
            tag, _ = Hashtag.objects.get_or_create(name=tag_name.lower())
            tag.posts.add(post)
        return post


class StorySerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    viewed = serializers.SerializerMethodField()
    views_count = serializers.SerializerMethodField()
    is_liked = serializers.SerializerMethodField()
    likes_count = serializers.SerializerMethodField()

    class Meta:
        model = Story
        fields = ['id', 'user', 'media', 'text', 'viewed', 'views_count', 'is_liked', 'likes_count', 'created_at', 'expires_at']
        read_only_fields = ['id', 'user', 'created_at', 'expires_at']

    def get_viewed(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.views.filter(user=request.user).exists()
        return False

    def get_views_count(self, obj):
        return obj.views.count()

    def get_is_liked(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return obj.likes.filter(user=request.user).exists()
        return False

    def get_likes_count(self, obj):
        return obj.likes.count()


class StoryViewSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = StoryView
        fields = ['id', 'user', 'created_at']


class StoryLikeSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = StoryLike
        fields = ['id', 'user', 'story', 'created_at']


class ConversationListSerializer(serializers.ModelSerializer):
    last_message = serializers.SerializerMethodField()
    other_user = serializers.SerializerMethodField()

    class Meta:
        model = DirectConversation
        fields = ['id', 'is_group', 'group_name', 'last_message', 'other_user', 'created_at', 'updated_at']

    def get_last_message(self, obj):
        msg = obj.messages.last()
        if msg:
            return {
                'id': msg.id,
                'text': msg.text[:100] if msg.text else '[Media]',
                'sender_id': msg.sender_id,
                'created_at': msg.created_at,
            }
        return None

    def get_other_user(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            other = obj.participants.exclude(id=request.user.id).first()
            if other:
                return UserSerializer(other, context=self.context).data
        return None


class MessageSerializer(serializers.ModelSerializer):
    sender = UserSerializer(read_only=True)
    seen_by_users = serializers.SerializerMethodField()

    class Meta:
        model = DirectMessage
        fields = ['id', 'conversation', 'sender', 'text', 'media', 'reply_to', 'seen_by', 'seen_by_users', 'created_at']
        read_only_fields = ['id', 'sender', 'created_at']

    def get_seen_by_users(self, obj):
        return SimpleUserSerializer(obj.seen_by.all(), many=True, context=self.context).data


class NotificationSerializer(serializers.ModelSerializer):
    actor = UserSerializer(read_only=True)

    class Meta:
        model = Notification
        fields = ['id', 'recipient', 'actor', 'verb', 'post', 'comment', 'read', 'created_at']
        read_only_fields = ['id', 'created_at']


class FollowerSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(source='follower.id')
    username = serializers.CharField(source='follower.username')
    profile_picture = serializers.SerializerMethodField()
    display_name = serializers.CharField(source='follower.profile.display_name')
    is_following = serializers.SerializerMethodField()

    class Meta:
        model = Follow
        fields = ['id', 'username', 'profile_picture', 'display_name', 'is_following']

    def get_profile_picture(self, obj):
        request = self.context.get('request')
        if obj.follower.profile and obj.follower.profile.profile_picture:
            if request:
                return request.build_absolute_uri(obj.follower.profile.profile_picture.url)
            return obj.follower.profile.profile_picture.url
        return None

    def get_is_following(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return Follow.objects.filter(
                follower=request.user, following=obj.follower
            ).exists()
        return False


class FollowingSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(source='following.id')
    username = serializers.CharField(source='following.username')
    profile_picture = serializers.SerializerMethodField()
    display_name = serializers.CharField(source='following.profile.display_name')
    is_following = serializers.SerializerMethodField()

    class Meta:
        model = Follow
        fields = ['id', 'username', 'profile_picture', 'display_name', 'is_following']

    def get_profile_picture(self, obj):
        request = self.context.get('request')
        if obj.following.profile and obj.following.profile.profile_picture:
            if request:
                return request.build_absolute_uri(obj.following.profile.profile_picture.url)
            return obj.following.profile.profile_picture.url
        return None

    def get_is_following(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            return True
        return False


class HighlightSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    stories = serializers.SerializerMethodField()
    stories_count = serializers.SerializerMethodField()

    class Meta:
        model = Highlight
        fields = ['id', 'user', 'title', 'cover', 'stories', 'stories_count', 'created_at']

    def get_stories_count(self, obj):
        return obj.items.count()

    def get_stories(self, obj):
        items = obj.items.select_related('story__user__profile').all()
        return [StorySerializer(it.story, context=self.context).data for it in items]


class CommentLikeSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = CommentLike
        fields = ['id', 'user', 'comment', 'created_at']


class ExplorePostSerializer(serializers.ModelSerializer):
    user = SimpleUserSerializer(read_only=True)
    media = PostMediaSerializer(many=True, read_only=True)
    likes_count = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()

    class Meta:
        model = Post
        fields = ['id', 'user', 'media', 'likes_count', 'comments_count']

    def get_likes_count(self, obj):
        val = getattr(obj, '_likes_count', None)
        return val if val is not None else obj.likes.count()

    def get_comments_count(self, obj):
        val = getattr(obj, '_comments_count', None)
        return val if val is not None else obj.comments.count()
