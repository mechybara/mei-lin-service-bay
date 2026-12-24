import sys; sys.path.insert(0,'da3/src')
import types, importlib
from depth_anything_3.cfg import create_object, load_config
from depth_anything_3.registry import MODEL_REGISTRY
print(list(MODEL_REGISTRY.keys()))
