"""Populate the configured Qdrant collection with the current lesson passages."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from academy.knowledge import index

if __name__=="__main__":
    try:print(index(),"course passages indexed")
    except (OSError,ValueError,KeyError,TypeError) as error:
        sys.exit(f"Indexing failed: {error}")
