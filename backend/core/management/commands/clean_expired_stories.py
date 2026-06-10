from django.core.management.base import BaseCommand
from django.utils import timezone

from core.models import Story


class Command(BaseCommand):
    help = 'Delete all expired stories and their associated media files'

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Only count expired stories without deleting them',
        )

    def handle(self, *args, **options):
        expired = Story.objects.filter(expires_at__lte=timezone.now())
        count = expired.count()

        if count == 0:
            self.stdout.write(self.style.SUCCESS('No expired stories found.'))
            return

        if options['dry_run']:
            self.stdout.write(f'{count} expired story(ies) would be deleted.')
            return

        expired.delete()
        self.stdout.write(self.style.SUCCESS(f'Successfully deleted {count} expired story(ies).'))
