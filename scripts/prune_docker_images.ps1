$ErrorActionPreference = "SilentlyContinue"

foreach ($repo in @("filafacil-go-backend", "filafacil-go-frontend")) {
    $ids = docker images $repo --format "{{.ID}}" | Select-Object -Unique
    if ($ids.Count -gt 2) {
        $toDelete = $ids[2..($ids.Count - 1)]
        foreach ($oldId in $toDelete) {
            Write-Host "Removendo imagem antiga de ${repo}: $oldId"
            docker rmi -f $oldId
        }
    }
}

docker image prune -f
Write-Host "Retenção concluída (máximo de 2 builds mantidas por serviço)."
