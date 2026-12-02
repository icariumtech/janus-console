"""Door conversion engine skeleton (Phase 37 Plan 04); behavior arrives in the GREEN commit."""
from dataclasses import dataclass, field

STAGES = ('pin', 'convert', 'all')


@dataclass
class ConversionResult:
    text: str
    changed: bool = False
    pinned: list = field(default_factory=list)
    converted: list = field(default_factory=list)
    status_rewrites: int = 0
    id_map: dict = field(default_factory=dict)
    errors: list = field(default_factory=list)
    warnings: list = field(default_factory=list)


def convert_text(text, stage='all'):
    return ConversionResult(text=text)
