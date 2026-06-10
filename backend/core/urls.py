from django.urls import path, include

from . import views

app_name = 'api'

urlpatterns = [
    # Auth
    path('auth/', include('core.urls_auth')),

    # Profiles
    path('profiles/me/', views.MyProfileView.as_view(), name='my-profile'),
    path('profiles/me/update/', views.UpdateProfileView.as_view(), name='update-profile'),
    path('profiles/<str:username>/', views.UserProfileView.as_view(), name='user-profile'),
    path('profiles/<str:username>/posts/', views.UserPostsView.as_view(), name='user-posts'),

    # Social
    path('follow/<str:username>/', views.FollowUserView.as_view(), name='follow-user'),
    path('unfollow/<str:username>/', views.UnfollowUserView.as_view(), name='unfollow-user'),
    path('<str:username>/followers/', views.FollowersView.as_view(), name='followers'),
    path('<str:username>/following/', views.FollowingView.as_view(), name='following'),
    path('block/<str:username>/', views.BlockUserView.as_view(), name='block-user'),
    path('unblock/<str:username>/', views.UnblockUserView.as_view(), name='unblock-user'),

    # Feed & Posts
    path('feed/', views.FeedView.as_view(), name='feed'),
    path('posts/explore/', views.ExploreFeedView.as_view(), name='explore-feed'),
    path('posts/detail/<int:post_id>/', views.GetPostView.as_view(), name='post-detail'),
    path('posts/', views.CreatePostView.as_view(), name='create-post'),
    path('posts/<int:post_id>/', views.DeletePostView.as_view(), name='delete-post'),
    path('posts/<int:post_id>/update/', views.UpdatePostView.as_view(), name='update-post'),
    path('posts/<int:post_id>/like/', views.LikePostView.as_view(), name='like-post'),
    path('posts/<int:post_id>/unlike/', views.UnlikePostView.as_view(), name='unlike-post'),
    path('posts/<int:post_id>/save/', views.SavePostView.as_view(), name='save-post'),
    path('posts/<int:post_id>/unsave/', views.UnsavePostView.as_view(), name='unsave-post'),

    # Comments
    path('posts/<int:post_id>/comments/', views.PostCommentsView.as_view(), name='post-comments'),
    path('posts/<int:post_id>/comments/create/', views.CreateCommentView.as_view(), name='create-comment'),
    path('comments/<int:comment_id>/', views.DeleteCommentView.as_view(), name='delete-comment'),
    path('comments/<int:comment_id>/like/', views.LikeCommentView.as_view(), name='like-comment'),
    path('comments/<int:comment_id>/unlike/', views.UnlikeCommentView.as_view(), name='unlike-comment'),

    # Stories
    path('stories/feed/', views.FeedStoriesView.as_view(), name='feed-stories'),
    path('stories/mine/', views.MyStoriesView.as_view(), name='my-stories'),
    path('stories/', views.CreateStoryView.as_view(), name='create-story'),
    path('stories/<int:story_id>/', views.DeleteStoryView.as_view(), name='delete-story'),
    path('stories/<int:story_id>/viewers/', views.StoryViewersView.as_view(), name='story-viewers'),
    path('stories/<int:story_id>/view/', views.ViewStoryView.as_view(), name='view-story'),
    path('stories/<int:story_id>/reply/', views.StoryReplyView.as_view(), name='reply-story'),
    path('stories/<int:story_id>/like/', views.LikeStoryView.as_view(), name='like-story'),
    path('stories/<int:story_id>/unlike/', views.UnlikeStoryView.as_view(), name='unlike-story'),

    # Messages
    path('conversations/', views.ConversationsView.as_view(), name='conversations'),
    path('conversations/create/', views.CreateConversationView.as_view(), name='create-conversation'),
    path('conversations/group/', views.CreateGroupConversationView.as_view(), name='create-group'),
    path('conversations/<int:conv_id>/messages/', views.ConversationMessagesView.as_view(), name='conv-messages'),
    path('conversations/<int:conv_id>/messages/send/', views.SendMessageView.as_view(), name='send-message'),
    path('conversations/<int:conv_id>/seen/', views.MarkConversationSeenView.as_view(), name='mark-seen'),

    # Search
    path('search/users/', views.SearchUsersView.as_view(), name='search-users'),
    path('search/posts/', views.SearchPostsView.as_view(), name='search-posts'),
    path('search/hashtags/', views.SearchHashtagsView.as_view(), name='search-hashtags'),

    # Notifications
    path('notifications/', views.NotificationsView.as_view(), name='notifications'),
    path('notifications/unread-count/', views.UnreadNotificationCountView.as_view(), name='unread-count'),
    path('notifications/read-all/', views.ReadAllNotificationsView.as_view(), name='read-all'),

    # Saved
    path('saved/', views.SavedPostsView.as_view(), name='saved-posts'),

    # Highlights
    path('highlights/create/', views.CreateHighlightView.as_view(), name='create-highlight'),
    path('highlights/<str:username>/', views.UserHighlightsView.as_view(), name='user-highlights'),
    path('highlights/<int:highlight_id>/delete/', views.DeleteHighlightView.as_view(), name='delete-highlight'),
    path('highlights/<int:highlight_id>/add-story/', views.AddStoryToHighlightView.as_view(), name='add-story-highlight'),

    # Online Status
    path('online/<str:username>/', views.OnlineStatusView.as_view(), name='online-status'),

    # Suggested
    path('suggested-users/', views.SuggestedUsersView.as_view(), name='suggested-users'),
]
