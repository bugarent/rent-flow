$target = "a15b76df"
for ($i = 0; $i -lt 30; $i++) {
  $raw = npx --% netlify api listSiteDeploys --data "{\"site_id\":\"987a8e55-1028-4fef-acfd-63934ca1589c\",\"per_page\":5}"
  if (-not $raw) {
    Write-Output "empty"
    Start-Sleep -Seconds 15
    continue
  }
  try {
    $deploys = $raw | ConvertFrom-Json
  } catch {
    Write-Output "parse-fail"
    Start-Sleep -Seconds 15
    continue
  }
  $hit = @($deploys) | Where-Object { $_.commit_ref -like "$target*" } | Select-Object -First 1
  if ($hit) {
    Write-Output ("state=$($hit.state) sha=$($hit.commit_ref.Substring(0,8))")
    if ($hit.state -eq "ready" -or $hit.state -eq "error") {
      if ($hit.error_message) { Write-Output $hit.error_message }
      break
    }
  } else {
    $first = @($deploys)[0]
    if ($first -and $first.commit_ref) {
      Write-Output ("waiting latest=$($first.commit_ref.Substring(0,8)) state=$($first.state)")
    } else {
      Write-Output "waiting no-deploys"
    }
  }
  Start-Sleep -Seconds 15
}
