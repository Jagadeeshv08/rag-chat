"""
Utility functions for the RAG worker
"""

import re
import unicodedata
from typing import List, Dict, Any
import structlog

logger = structlog.get_logger()

def clean_text(text: str) -> str:
    """Clean and normalize text"""
    if not text:
        return ""

    # Normalize unicode characters
    text = unicodedata.normalize('NFKD', text)

    # Remove excessive whitespace
    text = re.sub(r'\s+', ' ', text)

    # Remove page headers/footers (simple heuristic)
    lines = text.split('\n')
    cleaned_lines = []

    for line in lines:
        line = line.strip()

        # Skip very short lines that might be headers/footers
        if len(line) < 10:
            continue

        # Skip lines that are mostly numbers (page numbers, etc.)
        if re.match(r'^[\d\s\-\.]+$', line):
            continue

        cleaned_lines.append(line)

    return ' '.join(cleaned_lines)

def estimate_tokens(text: str) -> int:
    """Rough token count estimation"""
    # GPT models roughly use 1 token per 4 characters for English
    return len(text) // 4

def validate_chunk(chunk: Dict[str, Any]) -> bool:
    """Validate that a text chunk is worth processing"""
    content = chunk.get('content', '')

    # Minimum length check
    if len(content.strip()) < 50:
        return False

    # Check if content is mostly meaningful text
    alphanumeric_ratio = sum(1 for c in content if c.isalnum()) / len(content)
    if alphanumeric_ratio < 0.5:
        return False

    return True

def extract_metadata(text: str) -> Dict[str, Any]:
    """Extract metadata from text chunk"""
    metadata = {
        'char_count': len(text),
        'word_count': len(text.split()),
        'sentence_count': len(re.findall(r'[.!?]+', text)),
        'paragraph_count': len([p for p in text.split('\n\n') if p.strip()])
    }

    # Look for common document elements
    if re.search(r'\b(table|figure|chart)\s+\d+', text, re.IGNORECASE):
        metadata['contains_figures'] = True

    if re.search(r'\b(section|chapter)\s+\d+', text, re.IGNORECASE):
        metadata['contains_sections'] = True

    if re.search(r'\b(reference|citation|bibliography)', text, re.IGNORECASE):
        metadata['contains_references'] = True

    return metadata
