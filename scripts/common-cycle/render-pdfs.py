"""Typeset the editable manuscripts with Pandoc, Chromium and pypdf."""
import os
import re
import sys
import subprocess
import tempfile
from pathlib import Path
from pypdf import PdfWriter

sources = Path(__file__).resolve().parent / 'publications'
destination = sources.parents[2] / 'works/2612-3/documents'
sections = {
    'SCORE': ('05 VISUAL',),
    'MATHEMATICAL-PROPERTIES': ('03 —', '06 —', '09 —', '12 —'),
    'TECHNICAL-NOTES': ('06 OBSERVATION',),
}
css = (sources / 'print.css').read_text()
with tempfile.TemporaryDirectory() as directory:
    tmp = Path(directory)
    for name in sys.argv[1:] or sections:
        starts = sections[name]
        body = subprocess.check_output([
            os.getenv('PANDOC', 'pandoc'), str(sources / (name + '.md')),
            '--mathml', '--wrap=none', '-t', 'html5'
        ], text=True)
        for heading in starts:
            body = re.sub(r'(<h[23])([^>]*>' + re.escape(heading) + ')',
                          r'\1 class="new-page"\2', body)
        title = 'COMMON CYCLE — ' + name.replace('-', ' ')
        page = tmp / (name + '.html')
        page.write_text(f'<!doctype html><html lang="en"><meta charset="utf-8">'
                        f'<title>{title}</title><style>{css}</style><body class="{name.lower()}">{body}</body></html>')
        pdf = tmp / (name + '.pdf')
        subprocess.run([os.getenv('CHROME', 'google-chrome'), '--headless', '--disable-gpu',
                        '--disable-background-networking', '--user-data-dir=' + str(tmp/'profile'),
                        '--no-pdf-header-footer', '--print-to-pdf=' + str(pdf), page.as_uri()],
                       check=True)
        writer = PdfWriter(clone_from=pdf)
        writer.add_metadata({
            '/Title': title, '/Author': 'slvgallo', '/Copyright': '© 2026 slvgallo',
            '/Subject': 'Creative Commons Attribution-NonCommercial 4.0 International',
            '/License': 'https://creativecommons.org/licenses/by-nc/4.0/',
        })
        writer.write(destination / pdf.name)
