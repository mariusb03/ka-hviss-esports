"""Stream a Valve replay to local disk for the Steam sync worker."""
import bz2
import shutil
import sys
from urllib.request import urlopen

with urlopen(sys.argv[1], timeout=60) as response, bz2.BZ2File(response) as archive:
    with open(sys.argv[2], "wb") as output:
        shutil.copyfileobj(archive, output, length=1024 * 1024)
