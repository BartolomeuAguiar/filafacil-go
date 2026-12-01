#!/usr/bin/env bash
set -euo pipefail

# Mantém apenas as 2 últimas builds de cada imagem do FilaFácil Go e remove dangling/cache antigo
for repo in filafacil-go-backend filafacil-go-frontend; do
  mapfile -t ids < <(docker images "$repo" --format '{{.ID}}' | awk '!seen[$0]++')
  if (( ${#ids[@]} > 2 )); then
    for old_id in "${ids[@]:2}"; do
      echo "Removendo imagem antiga de $repo: $old_id"
      docker rmi -f "$old_id" || true
    done
  fi
done

docker image prune -f
echo "Retenção concluída (máximo de 2 builds mantidas por serviço)."
