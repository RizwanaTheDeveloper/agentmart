# Builds the solver's own Python in .python, next to this file. Nothing is installed on the computer and no project file changes.
# Run once:  powershell -ExecutionPolicy Bypass -File setup.ps1
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot; $python = Join-Path $here '.python'; $download = Join-Path $here '.python-download'
if (Test-Path (Join-Path $python 'python.exe')) { Write-Host '.python is already there.' } else {
  New-Item -ItemType Directory -Force $download | Out-Null
  $zip = Join-Path $download 'python.zip'
  Invoke-WebRequest 'https://www.nuget.org/api/v2/package/python/3.13.17' -OutFile $zip -UseBasicParsing
  Expand-Archive $zip (Join-Path $download 'package') -Force
  $exe = Join-Path $download 'package\tools\python.exe'
  $signed = Get-AuthenticodeSignature $exe
  if ($signed.Status -ne 'Valid' -or $signed.SignerCertificate.Subject -notlike '*Python Software Foundation*') { throw 'The Python download is not signed by the Python Software Foundation.' }
  Move-Item (Join-Path $download 'package\tools') $python
  Remove-Item $download -Recurse -Force
}
& (Join-Path $python 'python.exe') -m pip install --disable-pip-version-check --no-warn-script-location --only-binary :all: -r (Join-Path $here 'requirements.txt')
& (Join-Path $python 'python.exe') -c "import ortools; print('OR-Tools', ortools.__version__)"
