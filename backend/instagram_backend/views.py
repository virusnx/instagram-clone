import os
from pathlib import Path
from django.http import FileResponse, Http404, HttpResponseNotFound
from django.conf import settings

FRONTEND_DIR = Path(__file__).resolve().parent.parent.parent / 'frontend'

def serve_frontend(request, path=''):
    file_path = FRONTEND_DIR / path
    if file_path.is_file():
        return FileResponse(open(file_path, 'rb'))
    index_path = FRONTEND_DIR / 'index.html'
    if index_path.is_file():
        return FileResponse(open(index_path, 'rb'))
    raise Http404('Frontend not built')


def serve_spa(request):
    """Serve the frontend SPA - always serves index.html for any unmatched route"""
    file_path = FRONTEND_DIR / request.path.lstrip('/')
    if file_path.is_file():
        return FileResponse(open(file_path, 'rb'))
    index_path = FRONTEND_DIR / 'index.html'
    if index_path.is_file():
        return FileResponse(open(index_path, 'rb'))
    raise Http404('Frontend not built')
