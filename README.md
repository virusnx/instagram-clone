# Instagram Clone

A full-featured Instagram clone built with **Django REST Framework** backend and vanilla **JavaScript** frontend.

## Features

- **Authentication**: OTP-based login (email/phone), JWT tokens, register/logout
- **Feed**: Infinite scroll with cursor-based pagination, skeleton loading, double-tap like
- **Stories**: 24-hour expiry, progress bar, pause/resume, reply as DM, like stories
- **Highlights**: Create permanent highlight reels from stories, cover images
- **Messages**: Real-time conversations, emoji picker, online status, read receipts (double tick)
- **Profile**: Edit profile, follow/unfollow, public/private accounts, block users
- **Explore**: Grid layout with inline post detail modal
- **Search**: Live user/post/hashtag search with dropdown
- **Notifications**: Like, comment, follow, reply notifications with bell dropdown
- **Comments**: Nested replies, like comments, reply indicator
- **Dark Mode**: Full dark theme with toggle
- **Responsive**: Mobile-friendly with bottom nav

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Django 4.2 + Django REST Framework |
| Auth | SimpleJWT (access + refresh tokens) + OTP |
| Database | SQLite (dev) / PostgreSQL (prod) |
| Cache | Redis (optional, via django-redis) |
| Frontend | Vanilla JS (no framework), PWA-ready |
| CSS | Custom properties, responsive, dark/light themes |
| Media | Pillow, WhiteNoise |
| Tests | pytest + factory_boy (29 tests) |
| Deploy | Docker (multi-stage), Gunicorn |

## Project Structure

```
├── backend/
│   ├── core/
│   │   ├── models.py          # All database models
│   │   ├── views.py           # API views (class-based)
│   │   ├── serializers.py     # DRF serializers
│   │   ├── urls.py            # URL routing
│   │   ├── pagination.py      # Cursor pagination
│   │   ├── middleware.py      # Online user tracking
│   │   ├── utils.py           # Helpers (hashtag extraction)
│   │   ├── admin.py           # Django admin
│   │   └── migrations/        # Database migrations
│   ├── instagram_backend/
│   │   ├── settings.py        # Django settings
│   │   └── urls.py            # Root URL config
│   ├── manage.py
│   └── requirements.txt
├── frontend/
│   ├── index.html             # Feed page
│   ├── login.html             # Auth page
│   ├── profile.html           # Profile page
│   ├── search.html            # Explore/Search page
│   ├── messages.html          # Direct messages
│   ├── createPost.html        # Create post
│   ├── notifications.html     # Notifications page
│   ├── js/
│   │   ├── api.js             # API client
│   │   ├── auth.js            # Auth state
│   │   ├── feed.js            # Feed + stories + comments
│   │   ├── profile.js         # Profile + highlights
│   │   ├── messages.js        # Conversations + messaging
│   │   ├── search.js          # Explore + search
│   │   ├── notifications.js   # Notifications
│   │   ├── createPost.js      # Post creation
│   │   └── utils.js           # Shared utilities
│   └── css/
│       └── styles.css         # All styles
├── .gitignore
├── .env.example
└── README.md
```

## Quick Start

### Prerequisites
- Python 3.10+
- Node.js 18+ (for live server, optional)

### Setup

```bash
# 1. Clone and enter the project
git clone <repo-url> && cd instagram_clone

# 2. Create virtual environment
python -m venv venv
source venv/bin/activate  # Linux/Mac
# venv\Scripts\activate   # Windows

# 3. Install dependencies
pip install -r backend/requirements.txt

# 4. Run migrations
cd backend
python manage.py migrate

# 5. Create a superuser (optional)
python manage.py createsuperuser

# 6. Start Django server
python manage.py runserver 0.0.0.0:8000
```

Open `http://localhost:8000` in your browser.

## API Endpoints

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/request-otp/` | Request OTP (email or phone) |
| POST | `/api/auth/verify-otp/` | Verify OTP and login |
| POST | `/api/auth/register/` | Register new account |
| POST | `/api/auth/logout/` | Logout (blacklist token) |

### Posts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/feed/` | Feed (cursor pagination) |
| GET | `/api/posts/explore/` | Explore feed |
| GET | `/api/posts/detail/<id>/` | Post detail |
| POST | `/api/posts/` | Create post |
| DELETE | `/api/posts/<id>/` | Delete post |
| PATCH | `/api/posts/<id>/update/` | Update caption |
| POST | `/api/posts/<id>/like/` | Like post |
| DELETE | `/api/posts/<id>/unlike/` | Unlike post |
| POST | `/api/posts/<id>/save/` | Save post |
| DELETE | `/api/posts/<id>/unsave/` | Unsave post |

### Stories
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/stories/feed/` | Following stories |
| GET | `/api/stories/mine/` | My active stories |
| POST | `/api/stories/` | Create story |
| DELETE | `/api/stories/<id>/` | Delete story |
| POST | `/api/stories/<id>/view/` | Mark as viewed |
| POST | `/api/stories/<id>/reply/` | Reply to story |
| POST | `/api/stories/<id>/like/` | Like story |
| DELETE | `/api/stories/<id>/unlike/` | Unlike story |

### Highlights
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/highlights/<username>/` | User highlights |
| POST | `/api/highlights/create/` | Create highlight |
| DELETE | `/api/highlights/<id>/delete/` | Delete highlight |
| POST | `/api/highlights/<id>/add-story/` | Add story to highlight |

### Messages
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/conversations/` | List conversations |
| POST | `/api/conversations/create/` | Create DM |
| GET | `/api/conversations/<id>/messages/` | Get messages |
| POST | `/api/conversations/<id>/messages/send/` | Send message |
| POST | `/api/conversations/<id>/seen/` | Mark as seen |

### Social
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/follow/<username>/` | Follow user |
| DELETE | `/api/unfollow/<username>/` | Unfollow |
| GET | `/api/<username>/followers/` | Get followers |
| GET | `/api/<username>/following/` | Get following |
| POST | `/api/block/<username>/` | Block user |
| DELETE | `/api/unblock/<username>/` | Unblock |

### Other
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/online/<username>/` | Check online status |
| GET | `/api/notifications/` | List notifications |
| GET | `/api/search/users/?q=` | Search users |
| GET | `/api/search/posts/?q=` | Search posts |
| GET | `/api/search/hashtags/?q=` | Search hashtags |

## Deployment

## Running Tests

```bash
cd backend
pytest core/tests/ -v
```

## Docker

```bash
# Build & run
./run.sh docker

# Or manually
docker compose build
docker compose up -d
```

For production:
1. Set `DJANGO_DEBUG=False` in `.env`
2. Use PostgreSQL (`DB_ENGINE=django.db.backends.postgresql`)
3. Set a strong `DJANGO_SECRET_KEY`
4. Use Gunicorn + Nginx

```bash
# Production start
gunicorn instagram_backend.wsgi:application --workers 4 --bind 0.0.0.0:8000
```

## License

MIT
