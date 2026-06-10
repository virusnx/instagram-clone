import re
from django.core.files.uploadedfile import UploadedFile


def extract_hashtags(text):
    """Extract unique hashtag names (without the # symbol) from text."""
    return list(set(re.findall(r'#(\w+)', text)))


def is_image(file):
    """Check if a file is an image by content_type or extension."""
    if isinstance(file, UploadedFile):
        content_type = getattr(file, 'content_type', '')
        return content_type.startswith('image/')
    ext = str(file).lower()
    return ext.split('.')[-1] in ('jpg', 'jpeg', 'png', 'gif', 'webp')


def is_video(file):
    """Check if a file is a video by content_type or extension."""
    if isinstance(file, UploadedFile):
        content_type = getattr(file, 'content_type', '')
        return content_type.startswith('video/')
    ext = str(file).lower()
    return ext.split('.')[-1] in ('mp4', 'mov', 'avi', 'mkv')
