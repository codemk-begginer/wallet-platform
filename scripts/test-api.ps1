# Scénario de bout en bout de l'API (backend sur http://localhost:9000).
# Usage : powershell -ExecutionPolicy Bypass -File scripts\test-api.ps1
$ErrorActionPreference = 'Continue'
$base = 'http://localhost:9000/api'
$script:failures = 0

function Invoke-Api($method, $path, $body, $token) {
  $headers = @{}
  if ($token) { $headers.Authorization = "Bearer $token" }
  $params = @{ Method = $method; Uri = "$base$path"; Headers = $headers; UseBasicParsing = $true; TimeoutSec = 120 }
  if ($null -ne $body) {
    $params.ContentType = 'application/json; charset=utf-8'
    $params.Body = [Text.Encoding]::UTF8.GetBytes(($body | ConvertTo-Json -Compress))
  }
  try {
    $r = Invoke-WebRequest @params
    $text = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
    [pscustomobject]@{ Status = [int]$r.StatusCode; Body = ($text | ConvertFrom-Json) }
  } catch {
    $resp = $_.Exception.Response
    if (-not $resp) { return [pscustomobject]@{ Status = 0; Body = $_.Exception.Message } }
    $text = if ($_.ErrorDetails.Message) { $_.ErrorDetails.Message } else { (New-Object IO.StreamReader($resp.GetResponseStream())).ReadToEnd() }
    $parsed = try { $text | ConvertFrom-Json } catch { $text }
    [pscustomobject]@{ Status = [int]$resp.StatusCode; Body = $parsed }
  }
}

function Check($label, $condition, $detail) {
  if ($condition) { Write-Host "[OK]    $label" -ForegroundColor Green }
  else { Write-Host "[ECHEC] $label -> $detail" -ForegroundColor Red; $script:failures++ }
}

$suffix = Get-Random
$aliceEmail = "alice$suffix@test.com"
$bobEmail = "bob$suffix@test.com"

$alice = Invoke-Api POST /auth/register @{ email = $aliceEmail; fullName = 'Alice Test'; password = 'motdepasse1' }
Check 'Inscription Alice (201)' ($alice.Status -eq 201) ($alice.Body | ConvertTo-Json -Compress)
$ta = $alice.Body.token
$bob = Invoke-Api POST /auth/register @{ email = $bobEmail; fullName = 'Bob Test'; password = 'motdepasse2' }
Check 'Inscription Bob (201)' ($bob.Status -eq 201) $bob.Status
$tb = $bob.Body.token

$dup = Invoke-Api POST /auth/register @{ email = $aliceEmail; fullName = 'Alice'; password = 'motdepasse1' }
Check 'Email déjà utilisé refusé (409)' ($dup.Status -eq 409) $dup.Status
$bad = Invoke-Api POST /auth/login @{ email = $aliceEmail; password = 'faux' }
Check 'Mauvais mot de passe refusé (401)' ($bad.Status -eq 401) $bad.Status
$login = Invoke-Api POST /auth/login @{ email = $aliceEmail; password = 'motdepasse1' }
Check 'Connexion Alice (200)' ($login.Status -eq 200 -and $login.Body.token) $login.Status
$noToken = Invoke-Api GET /wallets $null $null
Check 'Accès sans jeton refusé (401)' ($noToken.Status -eq 401) $noToken.Status

$wa = (Invoke-Api POST /wallets @{ name = 'Principal'; currency = 'XAF' } $ta)
Check 'Création portefeuille Alice' ($wa.Status -eq 201) ($wa.Body | ConvertTo-Json -Compress)
$waId = $wa.Body.id
$wb = (Invoke-Api POST /wallets @{ name = 'Courant'; currency = 'XAF' } $tb)
$wbId = $wb.Body.id

$dep = Invoke-Api POST "/wallets/$waId/deposit" @{ amount = 10000; description = 'Salaire simulé' } $ta
Check 'Dépôt 10 000' ($dep.Status -eq 201 -and $dep.Body.reference -match '^TX-\d{8}-[A-Z0-9]{8}$') ($dep.Body | ConvertTo-Json -Compress)

$over = Invoke-Api POST "/wallets/$waId/withdraw" @{ amount = 6000 } $ta
Check 'Retrait au-delà du plafond par opération refusé' ($over.Status -eq 422 -and $over.Body.code -eq 'PER_TX_LIMIT') ($over.Body | ConvertTo-Json -Compress)

$wd = Invoke-Api POST "/wallets/$waId/withdraw" @{ amount = 1500.50 } $ta
Check 'Retrait 1 500,50' ($wd.Status -eq 201) ($wd.Body | ConvertTo-Json -Compress)

$tr = Invoke-Api POST /transfers @{ sourceWalletId = $waId; recipientEmail = $bobEmail; amount = 2500; description = 'Remboursement' } $ta
Check 'Transfert 2 500 vers Bob par email' ($tr.Status -eq 201) ($tr.Body | ConvertTo-Json -Compress)

$poor = Invoke-Api POST /transfers @{ sourceWalletId = $wbId; targetWalletId = $waId; amount = 4000 } $tb
Check 'Transfert avec solde insuffisant refusé' ($poor.Status -eq 422 -and $poor.Body.code -eq 'INSUFFICIENT_FUNDS') ($poor.Body | ConvertTo-Json -Compress)

$foreign = Invoke-Api POST "/wallets/$wbId/deposit" @{ amount = 50 } $ta
Check "Opération sur le portefeuille d'un autre refusée (404)" ($foreign.Status -eq 404) $foreign.Status

$neg = Invoke-Api POST "/wallets/$waId/deposit" @{ amount = -5 } $ta
Check 'Montant négatif refusé (400)' ($neg.Status -eq 400) $neg.Status

$balA = (Invoke-Api GET "/wallets/$waId" $null $ta).Body.balance
$balB = (Invoke-Api GET "/wallets/$wbId" $null $tb).Body.balance
Check "Solde Alice = 5 999,50 (obtenu : $balA)" ([decimal]$balA -eq 5999.50) $balA
Check "Solde Bob = 2 500 (obtenu : $balB)" ([decimal]$balB -eq 2500) $balB

$limits = Invoke-Api PUT "/wallets/$waId/limits" @{ perTransactionLimit = 1000; dailyLimit = 3000 } $ta
Check 'Modification des plafonds' ($limits.Status -eq 200 -and [decimal]$limits.Body.dailyLimit -eq 3000) ($limits.Body | ConvertTo-Json -Compress)
$daily = Invoke-Api POST "/wallets/$waId/withdraw" @{ amount = 500 } $ta
Check 'Plafond journalier dépassé (déjà 4 000,50 débités)' ($daily.Status -eq 422 -and $daily.Body.code -eq 'DAILY_LIMIT') ($daily.Body | ConvertTo-Json -Compress)

$block = Invoke-Api PUT "/wallets/$wbId/status" @{ status = 'BLOCKED' } $tb
$toBlocked = Invoke-Api POST /transfers @{ sourceWalletId = $waId; targetWalletId = $wbId; amount = 10 } $ta
Check 'Transfert vers un portefeuille bloqué refusé' ($block.Status -eq 200 -and $toBlocked.Body.code -eq 'TARGET_BLOCKED') ($toBlocked.Body | ConvertTo-Json -Compress)

$hist = (Invoke-Api GET '/transactions?size=50' $null $ta).Body
$failed = @($hist.items | Where-Object status -eq 'FAILED').Count
Check "Historique Alice : $($hist.total) opérations dont $failed échouées tracées" ($hist.total -eq 6 -and $failed -eq 3) $hist.total
$histB = (Invoke-Api GET '/transactions' $null $tb).Body
Check "Bob voit le transfert reçu mais pas les échecs d'Alice ($($histB.total) opération(s) visibles)" ((@($histB.items | Where-Object { $_.reference -eq $tr.Body.reference }).Count -eq 1) -and -not (@($histB.items | Where-Object { $_.status -eq 'FAILED' -and $_.initiatedBy -ne $bob.Body.user.id }).Count)) ''
$byRef = Invoke-Api GET "/transactions/$($tr.Body.reference)" $null $tb
Check 'Recherche par référence' ($byRef.Status -eq 200) $byRef.Status
$filtered = (Invoke-Api GET '/transactions?txType=DEPOSIT' $null $ta).Body
Check 'Filtre par type' ($filtered.total -eq 1) $filtered.total

$dash = Invoke-Api GET /dashboard $null $ta
Check 'Tableau de bord' ($dash.Status -eq 200 -and $dash.Body.walletCount -eq 1 -and $dash.Body.last30Days.Count -ge 1) ($dash.Body | ConvertTo-Json -Depth 4 -Compress)

$audit = (Invoke-Api GET /audit $null $ta).Body
Check "Journal d'audit : $($audit.total) entrées" ($audit.total -ge 8) (($audit.items | ForEach-Object action) -join ', ')

Write-Host ''
if ($script:failures -eq 0) { Write-Host 'Tous les tests sont passés.' -ForegroundColor Green }
else { Write-Host "$($script:failures) test(s) en échec." -ForegroundColor Red; exit 1 }
