from django.utils import timezone


class OnlineUserMiddleware:
    """Update the authenticated user's `last_seen` timestamp on every request."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.user.is_authenticated:
            User = request.user.__class__
            User.objects.filter(id=request.user.id).update(last_seen=timezone.now())
        return self.get_response(request)
