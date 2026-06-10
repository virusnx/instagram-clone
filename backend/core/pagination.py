from rest_framework.pagination import CursorPagination as BaseCursorPagination
from rest_framework.pagination import PageNumberPagination


class CursorPagination(BaseCursorPagination):
    """Default cursor-based pagination: 20 items, newest first."""
    page_size = 20
    ordering = '-created_at'


class StandardPagination(PageNumberPagination):
    """Page-number-based pagination: 20 items per page."""
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100
