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

$failRef = $daily.Body.reference
Check "Référence de l'opération refusée renvoyée ($failRef)" ($failRef -match '^TX-\d{8}-[A-Z0-9]{8}$') ($daily.Body | ConvertTo-Json -Compress)

# --- Côté administrateur ---
$adminEmail = if ($env:ADMIN_EMAIL) { $env:ADMIN_EMAIL } else { 'admin@korapay.test' }
$adminPassword = if ($env:ADMIN_PASSWORD) { $env:ADMIN_PASSWORD } else { 'Admin12345' }
$adm = Invoke-Api POST /auth/login @{ email = $adminEmail; password = $adminPassword }
Check 'Connexion administrateur (rôle ADMIN)' ($adm.Status -eq 200 -and $adm.Body.user.role -eq 'ADMIN') ($adm.Body | ConvertTo-Json -Compress)
$tadm = $adm.Body.token

$forbidden = Invoke-Api GET /admin/transactions $null $ta
Check 'Un utilisateur ne peut pas accéder à /api/admin (403)' ($forbidden.Status -eq 403) $forbidden.Status
$anon = Invoke-Api GET /admin/overview $null $null
Check 'Accès admin sans jeton refusé (401)' ($anon.Status -eq 401) $anon.Status

$ov = Invoke-Api GET /admin/overview $null $tadm
Check "Vue d'ensemble admin ($($ov.Body.counters.users) utilisateurs)" ($ov.Status -eq 200 -and $ov.Body.counters.users -ge 2 -and $ov.Body.recent.Count -ge 1) ($ov.Body | ConvertTo-Json -Depth 3 -Compress)

$allTx = (Invoke-Api GET "/admin/transactions?q=$aliceEmail&size=50" $null $tadm).Body
# 6 opérations initiées par Alice + la tentative refusée de Bob vers son portefeuille.
Check "L'admin voit toutes les opérations liées à Alice, échecs compris ($($allTx.total))" ($allTx.total -eq 7) $allTx.total
$trRow = @($allTx.items | Where-Object { $_.transaction.reference -eq $tr.Body.reference })[0]
Check 'Transfert affiché avec émetteur et bénéficiaire' ($trRow.source.ownerEmail -eq $aliceEmail -and $trRow.target.ownerEmail -eq $bobEmail -and $trRow.initiator.email -eq $aliceEmail) ($trRow | ConvertTo-Json -Depth 3 -Compress)
$failedOnly = (Invoke-Api GET "/admin/transactions?q=$aliceEmail&status=FAILED" $null $tadm).Body
Check 'Filtre admin par statut FAILED' ($failedOnly.total -eq 4) $failedOnly.total
$byUser = (Invoke-Api GET "/admin/transactions?userId=$($bob.Body.user.id)" $null $tadm).Body
Check "Filtre admin par utilisateur (Bob : $($byUser.total))" ($byUser.total -eq 3) $byUser.total
$byRefAdm = (Invoke-Api GET "/admin/transactions?q=$($tr.Body.reference)" $null $tadm).Body
Check "Recherche admin par référence (vue des 2 côtés)" ($byRefAdm.total -eq 1) $byRefAdm.total
$badDate = Invoke-Api GET '/admin/transactions?from=2026-13-45' $null $tadm
Check 'Date de filtre invalide refusée (400)' ($badDate.Status -eq 400) $badDate.Status

$usersPage = (Invoke-Api GET "/admin/users?q=$suffix" $null $tadm).Body
Check "Liste des utilisateurs filtrée ($($usersPage.total))" ($usersPage.total -eq 2) $usersPage.total
$aliceId = $alice.Body.user.id
$detail = Invoke-Api GET "/admin/users/$aliceId" $null $tadm
Check 'Fiche utilisateur avec portefeuilles et opérations' ($detail.Status -eq 200 -and $detail.Body.wallets.Count -eq 1 -and $detail.Body.recentTransactions.Count -ge 1) $detail.Status

$noReason = Invoke-Api PUT "/admin/users/$aliceId/kyc" @{ status = 'REJECTED' } $tadm
Check 'Refus KYC sans motif refusé (400)' ($noReason.Status -eq 400) $noReason.Status
$rej = Invoke-Api PUT "/admin/users/$aliceId/kyc" @{ status = 'REJECTED'; reason = 'Pièce illisible' } $tadm
Check 'Refus KYC avec motif' ($rej.Status -eq 200 -and $rej.Body.kycStatus -eq 'REJECTED' -and $rej.Body.kycRejectionReason -eq 'Pièce illisible') ($rej.Body | ConvertTo-Json -Compress)
$ok = Invoke-Api PUT "/admin/users/$aliceId/kyc" @{ status = 'VERIFIED' } $tadm
Check 'Validation KYC' ($ok.Status -eq 200 -and $ok.Body.kycStatus -eq 'VERIFIED') ($ok.Body | ConvertTo-Json -Compress)
$me = (Invoke-Api GET /auth/me $null $ta).Body
Check "Alice voit son KYC vérifié" ($me.kycStatus -eq 'VERIFIED') $me.kycStatus
$userKyc = Invoke-Api PUT "/admin/users/$aliceId/kyc" @{ status = 'VERIFIED' } $ta
Check 'Un utilisateur ne peut pas réviser un KYC (403)' ($userKyc.Status -eq 403) $userKyc.Status

$admBlock = Invoke-Api PUT "/admin/wallets/$waId/status" @{ status = 'BLOCKED' } $tadm
Check "Blocage d'un portefeuille par l'admin" ($admBlock.Status -eq 200 -and $admBlock.Body.status -eq 'BLOCKED' -and $admBlock.Body.blockedByAdmin) ($admBlock.Body | ConvertTo-Json -Compress)
$selfUnblock = Invoke-Api PUT "/wallets/$waId/status" @{ status = 'ACTIVE' } $ta
Check "Le propriétaire ne peut pas débloquer (403 BLOCKED_BY_ADMIN)" ($selfUnblock.Status -eq 403 -and $selfUnblock.Body.code -eq 'BLOCKED_BY_ADMIN') ($selfUnblock.Body | ConvertTo-Json -Compress)
$blockedDep = Invoke-Api POST "/wallets/$waId/deposit" @{ amount = 10 } $ta
Check 'Dépôt sur portefeuille bloqué par admin refusé' ($blockedDep.Status -eq 422 -and $blockedDep.Body.code -eq 'WALLET_BLOCKED' -and $blockedDep.Body.reference) ($blockedDep.Body | ConvertTo-Json -Compress)
$admUnblock = Invoke-Api PUT "/admin/wallets/$waId/status" @{ status = 'ACTIVE' } $tadm
Check "Déblocage par l'admin" ($admUnblock.Status -eq 200 -and $admUnblock.Body.status -eq 'ACTIVE' -and -not $admUnblock.Body.blockedByAdmin) ($admUnblock.Body | ConvertTo-Json -Compress)

$globalAudit = (Invoke-Api GET "/admin/audit?q=$aliceEmail&size=100" $null $tadm).Body
$acts = @($globalAudit.items | ForEach-Object { $_.log.action })
Check "Journal global : décisions admin tracées" (($acts -contains 'KYC_VERIFIED') -and ($acts -contains 'WALLET_BLOCKED_BY_ADMIN') -and $globalAudit.actions.Count -ge 5) ($acts -join ', ')
$adminAudit = (Invoke-Api GET "/admin/audit?action=ADMIN_WALLET_BLOCKED" $null $tadm).Body
Check "Filtre du journal global par action" ($adminAudit.total -ge 1) $adminAudit.total

Write-Host ''
if ($script:failures -eq 0) { Write-Host 'Tous les tests sont passés.' -ForegroundColor Green }
else { Write-Host "$($script:failures) test(s) en échec." -ForegroundColor Red; exit 1 }
