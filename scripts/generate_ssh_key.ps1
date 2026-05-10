$pub1 = Join-Path $env:USERPROFILE '.ssh\id_ed25519.pub'
$pub2 = Join-Path $env:USERPROFILE '.ssh\id_rsa.pub'
if (Test-Path $pub1) { Get-Content $pub1; exit }
elseif (Test-Path $pub2) { Get-Content $pub2; exit }
else {
    $keyPath = Join-Path $env:USERPROFILE '.ssh\\id_ed25519'
    & ssh-keygen -t ed25519 -C 'ahemed2019029@stud.kuet.ac.bd' -f $keyPath -N ''
    Get-Content ($keyPath + '.pub')
}
