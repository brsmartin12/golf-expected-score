"""rescope to the expected score calculator

The app stopped being a round log and became an expected-score calculator, so
everything that existed only to store and grade rounds goes:

  rounds, users
      The calculator takes a Handicap Index typed in on the day and stores
      nothing about the golfer. Courses and tees were never per-user.

  tees.front_/back_course_rating, tees.front_/back_slope_rating
      Existed to grade nine-hole rounds. Dropping a column drops the CHECK
      constraints on it, so the four ck_tee_*_nine/slope constraints go too.

THIS DELETES DATA. Every logged round goes with the table, and downgrade()
recreates the empty tables, not the rows. Run `make backup` before upgrading a
database whose rounds you want to keep.

Revision ID: 16e774e27bde
Revises: 41d9006307fc
Create Date: 2026-12-20 00:52:07.144016

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '16e774e27bde'
down_revision: Union[str, Sequence[str], None] = '41d9006307fc'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.drop_index(op.f('ix_rounds_tee_id'), table_name='rounds')
    op.drop_index(op.f('ix_rounds_user_id'), table_name='rounds')
    op.drop_table('rounds')
    op.drop_table('users')
    op.drop_column('tees', 'front_course_rating')
    op.drop_column('tees', 'back_course_rating')
    op.drop_column('tees', 'back_slope_rating')
    op.drop_column('tees', 'front_slope_rating')


def downgrade() -> None:
    """Downgrade schema."""
    op.add_column('tees', sa.Column('front_slope_rating', sa.INTEGER(), autoincrement=False, nullable=True))
    op.add_column('tees', sa.Column('back_slope_rating', sa.INTEGER(), autoincrement=False, nullable=True))
    op.add_column('tees', sa.Column('back_course_rating', sa.NUMERIC(precision=4, scale=1), autoincrement=False, nullable=True))
    op.add_column('tees', sa.Column('front_course_rating', sa.NUMERIC(precision=4, scale=1), autoincrement=False, nullable=True))
    # Autogenerate does not see CHECK constraints, so these are restored by
    # hand -- the previous migration's downgrade drops them by name.
    op.create_check_constraint('ck_tee_back_nine_complete', 'tees', '(back_course_rating IS NULL) = (back_slope_rating IS NULL)')
    op.create_check_constraint('ck_tee_back_slope_in_whs_range', 'tees', 'back_slope_rating IS NULL OR back_slope_rating BETWEEN 55 AND 155')
    op.create_check_constraint('ck_tee_front_nine_complete', 'tees', '(front_course_rating IS NULL) = (front_slope_rating IS NULL)')
    op.create_check_constraint('ck_tee_front_slope_in_whs_range', 'tees', 'front_slope_rating IS NULL OR front_slope_rating BETWEEN 55 AND 155')
    op.create_table('users',
    sa.Column('id', sa.INTEGER(), autoincrement=True, nullable=False),
    sa.Column('email', sa.VARCHAR(length=320), autoincrement=False, nullable=False),
    sa.Column('display_name', sa.VARCHAR(length=80), autoincrement=False, nullable=False),
    sa.Column('created_at', postgresql.TIMESTAMP(timezone=True), server_default=sa.text('now()'), autoincrement=False, nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('users_pkey')),
    sa.UniqueConstraint('email', name=op.f('users_email_key'))
    )
    op.create_table('rounds',
    sa.Column('id', sa.INTEGER(), autoincrement=True, nullable=False),
    sa.Column('user_id', sa.INTEGER(), autoincrement=False, nullable=False),
    sa.Column('tee_id', sa.INTEGER(), autoincrement=False, nullable=False),
    sa.Column('played_on', sa.DATE(), autoincrement=False, nullable=False),
    sa.Column('gross_score', sa.INTEGER(), autoincrement=False, nullable=False),
    sa.Column('pcc', sa.INTEGER(), server_default=sa.text('0'), autoincrement=False, nullable=False),
    sa.Column('notes', sa.VARCHAR(length=500), autoincrement=False, nullable=True),
    sa.Column('created_at', postgresql.TIMESTAMP(timezone=True), server_default=sa.text('now()'), autoincrement=False, nullable=False),
    sa.Column('nine', sa.VARCHAR(length=5), autoincrement=False, nullable=True),
    sa.CheckConstraint("nine IS NULL OR nine IN ('front', 'back')", name=op.f('ck_round_nine_is_front_or_back')),
    sa.CheckConstraint("pcc BETWEEN -1 AND 3", name=op.f('ck_round_pcc_in_whs_range')),
    sa.CheckConstraint('gross_score > 0', name=op.f('ck_round_score_positive')),
    sa.ForeignKeyConstraint(['tee_id'], ['tees.id'], name=op.f('rounds_tee_id_fkey')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('rounds_user_id_fkey'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('rounds_pkey'))
    )
    op.create_index(op.f('ix_rounds_user_id'), 'rounds', ['user_id'], unique=False)
    op.create_index(op.f('ix_rounds_tee_id'), 'rounds', ['tee_id'], unique=False)
