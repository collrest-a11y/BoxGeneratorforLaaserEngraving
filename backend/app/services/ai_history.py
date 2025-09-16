"""
AI Generation History and Management System.

Tracks AI image generation history, manages user sessions, provides analytics,
and enables regeneration of previous prompts with improvements.
"""

import logging
import uuid
import json
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List, Tuple
from dataclasses import dataclass, asdict
from pathlib import Path
import sqlite3
from contextlib import contextmanager

from ..core.config import get_settings
from ..core.exceptions import ProcessingError

logger = logging.getLogger(__name__)
settings = get_settings()


@dataclass
class GenerationHistoryEntry:
    """Single generation history entry."""
    id: str
    user_id: str
    prompt: str
    negative_prompt: Optional[str]
    model_id: str
    parameters: Dict[str, Any]
    image_paths: List[str]
    quality_score: float
    generation_time: float
    optimization_applied: bool
    laser_type: str
    material_type: str
    created_at: datetime
    tags: List[str]
    is_favorite: bool = False
    rating: Optional[int] = None  # 1-5 stars
    notes: Optional[str] = None


@dataclass
class GenerationStats:
    """User generation statistics."""
    total_generations: int
    successful_generations: int
    average_quality_score: float
    average_generation_time: float
    favorite_models: List[Tuple[str, int]]
    popular_styles: List[Tuple[str, int]]
    total_time_spent: float


class AIHistoryManager:
    """
    Manages AI generation history, user preferences, and analytics.
    Provides search, filtering, and regeneration capabilities.
    """

    def __init__(self):
        """Initialize the AI history manager."""
        self.db_path = Path(getattr(settings, 'DATA_DIR', 'data')) / 'ai_history.db'
        self.db_path.parent.mkdir(exist_ok=True, parents=True)

        self._initialize_database()

        logger.info(f"AI History Manager initialized with database: {self.db_path}")

    def _initialize_database(self):
        """Initialize SQLite database for history storage."""
        with self._get_db_connection() as conn:
            conn.execute('''
                CREATE TABLE IF NOT EXISTS generation_history (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    prompt TEXT NOT NULL,
                    negative_prompt TEXT,
                    model_id TEXT NOT NULL,
                    parameters TEXT NOT NULL,
                    image_paths TEXT NOT NULL,
                    quality_score REAL,
                    generation_time REAL,
                    optimization_applied BOOLEAN,
                    laser_type TEXT,
                    material_type TEXT,
                    created_at TIMESTAMP,
                    tags TEXT,
                    is_favorite BOOLEAN DEFAULT FALSE,
                    rating INTEGER,
                    notes TEXT,
                    UNIQUE(id)
                )
            ''')

            conn.execute('''
                CREATE INDEX IF NOT EXISTS idx_user_id ON generation_history(user_id);
            ''')

            conn.execute('''
                CREATE INDEX IF NOT EXISTS idx_created_at ON generation_history(created_at);
            ''')

            conn.execute('''
                CREATE INDEX IF NOT EXISTS idx_model_id ON generation_history(model_id);
            ''')

    @contextmanager
    def _get_db_connection(self):
        """Get database connection with proper cleanup."""
        conn = sqlite3.connect(str(self.db_path))
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    async def add_generation(
        self,
        user_id: str,
        prompt: str,
        model_id: str,
        parameters: Dict[str, Any],
        image_paths: List[str],
        quality_score: float,
        generation_time: float,
        optimization_applied: bool = True,
        laser_type: str = "engraving",
        material_type: str = "wood",
        negative_prompt: Optional[str] = None,
        tags: List[str] = None
    ) -> str:
        """
        Add a new generation to history.

        Args:
            user_id: ID of the user who created the generation
            prompt: Text prompt used
            model_id: AI model used
            parameters: Generation parameters
            image_paths: List of generated image file paths
            quality_score: Quality score of generation
            generation_time: Time taken to generate
            optimization_applied: Whether laser optimization was applied
            laser_type: Type of laser operation
            material_type: Target material type
            negative_prompt: Negative prompt used
            tags: Optional tags for categorization

        Returns:
            Generated entry ID
        """
        try:
            entry_id = str(uuid.uuid4())

            entry = GenerationHistoryEntry(
                id=entry_id,
                user_id=user_id,
                prompt=prompt,
                negative_prompt=negative_prompt,
                model_id=model_id,
                parameters=parameters,
                image_paths=image_paths,
                quality_score=quality_score,
                generation_time=generation_time,
                optimization_applied=optimization_applied,
                laser_type=laser_type,
                material_type=material_type,
                created_at=datetime.utcnow(),
                tags=tags or [],
                is_favorite=False
            )

            with self._get_db_connection() as conn:
                conn.execute('''
                    INSERT INTO generation_history (
                        id, user_id, prompt, negative_prompt, model_id, parameters,
                        image_paths, quality_score, generation_time, optimization_applied,
                        laser_type, material_type, created_at, tags, is_favorite
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ''', (
                    entry.id, entry.user_id, entry.prompt, entry.negative_prompt,
                    entry.model_id, json.dumps(entry.parameters),
                    json.dumps(entry.image_paths), entry.quality_score,
                    entry.generation_time, entry.optimization_applied,
                    entry.laser_type, entry.material_type, entry.created_at.isoformat(),
                    json.dumps(entry.tags), entry.is_favorite
                ))

            logger.info(f"Added generation history entry: {entry_id}")
            return entry_id

        except Exception as e:
            logger.error(f"Failed to add generation history: {str(e)}")
            raise ProcessingError(f"Failed to add generation to history: {str(e)}")

    async def get_user_history(
        self,
        user_id: str,
        limit: int = 50,
        offset: int = 0,
        filter_params: Optional[Dict[str, Any]] = None
    ) -> List[GenerationHistoryEntry]:
        """
        Get user's generation history with filtering.

        Args:
            user_id: User ID to get history for
            limit: Maximum number of entries to return
            offset: Offset for pagination
            filter_params: Optional filtering parameters

        Returns:
            List of history entries
        """
        try:
            query = '''
                SELECT * FROM generation_history
                WHERE user_id = ?
            '''
            params = [user_id]

            # Apply filters
            if filter_params:
                if 'model_id' in filter_params:
                    query += ' AND model_id = ?'
                    params.append(filter_params['model_id'])

                if 'laser_type' in filter_params:
                    query += ' AND laser_type = ?'
                    params.append(filter_params['laser_type'])

                if 'material_type' in filter_params:
                    query += ' AND material_type = ?'
                    params.append(filter_params['material_type'])

                if 'favorites_only' in filter_params and filter_params['favorites_only']:
                    query += ' AND is_favorite = TRUE'

                if 'min_quality' in filter_params:
                    query += ' AND quality_score >= ?'
                    params.append(filter_params['min_quality'])

                if 'date_from' in filter_params:
                    query += ' AND created_at >= ?'
                    params.append(filter_params['date_from'])

                if 'date_to' in filter_params:
                    query += ' AND created_at <= ?'
                    params.append(filter_params['date_to'])

            query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?'
            params.extend([limit, offset])

            with self._get_db_connection() as conn:
                cursor = conn.execute(query, params)
                rows = cursor.fetchall()

            entries = []
            for row in rows:
                entry = GenerationHistoryEntry(
                    id=row['id'],
                    user_id=row['user_id'],
                    prompt=row['prompt'],
                    negative_prompt=row['negative_prompt'],
                    model_id=row['model_id'],
                    parameters=json.loads(row['parameters']),
                    image_paths=json.loads(row['image_paths']),
                    quality_score=row['quality_score'],
                    generation_time=row['generation_time'],
                    optimization_applied=row['optimization_applied'],
                    laser_type=row['laser_type'],
                    material_type=row['material_type'],
                    created_at=datetime.fromisoformat(row['created_at']),
                    tags=json.loads(row['tags']) if row['tags'] else [],
                    is_favorite=row['is_favorite'],
                    rating=row['rating'],
                    notes=row['notes']
                )
                entries.append(entry)

            return entries

        except Exception as e:
            logger.error(f"Failed to get user history: {str(e)}")
            raise ProcessingError(f"Failed to retrieve generation history: {str(e)}")

    async def search_history(
        self,
        user_id: str,
        search_query: str,
        limit: int = 50
    ) -> List[GenerationHistoryEntry]:
        """
        Search through generation history by prompt text.

        Args:
            user_id: User ID to search within
            search_query: Search query
            limit: Maximum results to return

        Returns:
            List of matching history entries
        """
        try:
            with self._get_db_connection() as conn:
                cursor = conn.execute('''
                    SELECT * FROM generation_history
                    WHERE user_id = ? AND (
                        prompt LIKE ? OR notes LIKE ? OR tags LIKE ?
                    )
                    ORDER BY created_at DESC
                    LIMIT ?
                ''', (user_id, f'%{search_query}%', f'%{search_query}%', f'%{search_query}%', limit))

                rows = cursor.fetchall()

            entries = []
            for row in rows:
                entry = GenerationHistoryEntry(
                    id=row['id'],
                    user_id=row['user_id'],
                    prompt=row['prompt'],
                    negative_prompt=row['negative_prompt'],
                    model_id=row['model_id'],
                    parameters=json.loads(row['parameters']),
                    image_paths=json.loads(row['image_paths']),
                    quality_score=row['quality_score'],
                    generation_time=row['generation_time'],
                    optimization_applied=row['optimization_applied'],
                    laser_type=row['laser_type'],
                    material_type=row['material_type'],
                    created_at=datetime.fromisoformat(row['created_at']),
                    tags=json.loads(row['tags']) if row['tags'] else [],
                    is_favorite=row['is_favorite'],
                    rating=row['rating'],
                    notes=row['notes']
                )
                entries.append(entry)

            return entries

        except Exception as e:
            logger.error(f"Failed to search history: {str(e)}")
            raise ProcessingError(f"Failed to search generation history: {str(e)}")

    async def update_entry(
        self,
        entry_id: str,
        user_id: str,
        updates: Dict[str, Any]
    ) -> bool:
        """
        Update a history entry (rating, notes, favorite status, tags).

        Args:
            entry_id: Entry ID to update
            user_id: User ID (for security)
            updates: Dictionary of updates to apply

        Returns:
            Success status
        """
        try:
            allowed_updates = {'rating', 'notes', 'is_favorite', 'tags'}
            updates = {k: v for k, v in updates.items() if k in allowed_updates}

            if not updates:
                return False

            set_clauses = []
            params = []

            for key, value in updates.items():
                if key == 'tags' and isinstance(value, list):
                    set_clauses.append(f'{key} = ?')
                    params.append(json.dumps(value))
                else:
                    set_clauses.append(f'{key} = ?')
                    params.append(value)

            params.extend([entry_id, user_id])

            query = f'''
                UPDATE generation_history
                SET {', '.join(set_clauses)}
                WHERE id = ? AND user_id = ?
            '''

            with self._get_db_connection() as conn:
                cursor = conn.execute(query, params)
                updated = cursor.rowcount > 0

            logger.info(f"Updated history entry {entry_id}: {updated}")
            return updated

        except Exception as e:
            logger.error(f"Failed to update history entry: {str(e)}")
            raise ProcessingError(f"Failed to update history entry: {str(e)}")

    async def get_user_stats(self, user_id: str) -> GenerationStats:
        """
        Get user's generation statistics.

        Args:
            user_id: User ID to get stats for

        Returns:
            GenerationStats object
        """
        try:
            with self._get_db_connection() as conn:
                # Basic stats
                cursor = conn.execute('''
                    SELECT
                        COUNT(*) as total_generations,
                        COUNT(CASE WHEN quality_score > 0.5 THEN 1 END) as successful_generations,
                        AVG(quality_score) as avg_quality,
                        AVG(generation_time) as avg_time,
                        SUM(generation_time) as total_time
                    FROM generation_history
                    WHERE user_id = ?
                ''', (user_id,))

                basic_stats = cursor.fetchone()

                # Favorite models
                cursor = conn.execute('''
                    SELECT model_id, COUNT(*) as usage_count
                    FROM generation_history
                    WHERE user_id = ?
                    GROUP BY model_id
                    ORDER BY usage_count DESC
                    LIMIT 5
                ''', (user_id,))

                favorite_models = [(row['model_id'], row['usage_count']) for row in cursor.fetchall()]

                # Popular styles (based on laser_type)
                cursor = conn.execute('''
                    SELECT laser_type, COUNT(*) as usage_count
                    FROM generation_history
                    WHERE user_id = ?
                    GROUP BY laser_type
                    ORDER BY usage_count DESC
                    LIMIT 5
                ''', (user_id,))

                popular_styles = [(row['laser_type'], row['usage_count']) for row in cursor.fetchall()]

            stats = GenerationStats(
                total_generations=basic_stats['total_generations'],
                successful_generations=basic_stats['successful_generations'],
                average_quality_score=basic_stats['avg_quality'] or 0.0,
                average_generation_time=basic_stats['avg_time'] or 0.0,
                favorite_models=favorite_models,
                popular_styles=popular_styles,
                total_time_spent=basic_stats['total_time'] or 0.0
            )

            return stats

        except Exception as e:
            logger.error(f"Failed to get user stats: {str(e)}")
            raise ProcessingError(f"Failed to retrieve user statistics: {str(e)}")

    async def get_similar_prompts(
        self,
        user_id: str,
        prompt: str,
        limit: int = 10
    ) -> List[GenerationHistoryEntry]:
        """
        Find similar prompts from user's history.

        Args:
            user_id: User ID
            prompt: Prompt to find similar to
            limit: Maximum results

        Returns:
            List of similar history entries
        """
        try:
            # Simple similarity based on word overlap
            prompt_words = set(prompt.lower().split())

            entries = await self.get_user_history(user_id, limit=200)  # Get more for comparison

            similar_entries = []
            for entry in entries:
                entry_words = set(entry.prompt.lower().split())
                overlap = len(prompt_words.intersection(entry_words))
                similarity = overlap / max(len(prompt_words), len(entry_words))

                if similarity > 0.3:  # 30% similarity threshold
                    similar_entries.append((entry, similarity))

            # Sort by similarity and quality
            similar_entries.sort(key=lambda x: (x[1], x[0].quality_score), reverse=True)

            return [entry for entry, _ in similar_entries[:limit]]

        except Exception as e:
            logger.error(f"Failed to find similar prompts: {str(e)}")
            return []

    async def cleanup_old_entries(self, days_to_keep: int = 90) -> int:
        """
        Clean up old history entries.

        Args:
            days_to_keep: Number of days to keep

        Returns:
            Number of entries deleted
        """
        try:
            cutoff_date = datetime.utcnow() - timedelta(days=days_to_keep)

            with self._get_db_connection() as conn:
                cursor = conn.execute('''
                    DELETE FROM generation_history
                    WHERE created_at < ? AND is_favorite = FALSE
                ''', (cutoff_date.isoformat(),))

                deleted_count = cursor.rowcount

            logger.info(f"Cleaned up {deleted_count} old history entries")
            return deleted_count

        except Exception as e:
            logger.error(f"Failed to cleanup old entries: {str(e)}")
            return 0

    async def export_user_history(self, user_id: str) -> str:
        """
        Export user's complete history as JSON.

        Args:
            user_id: User ID to export

        Returns:
            JSON string of user's history
        """
        try:
            entries = await self.get_user_history(user_id, limit=10000)  # Export all

            export_data = {
                'user_id': user_id,
                'export_date': datetime.utcnow().isoformat(),
                'total_entries': len(entries),
                'entries': [asdict(entry) for entry in entries]
            }

            # Convert datetime objects to ISO format
            for entry_data in export_data['entries']:
                entry_data['created_at'] = entry_data['created_at'].isoformat()

            return json.dumps(export_data, indent=2)

        except Exception as e:
            logger.error(f"Failed to export user history: {str(e)}")
            raise ProcessingError(f"Failed to export user history: {str(e)}")


# Global instance
ai_history_manager = AIHistoryManager()