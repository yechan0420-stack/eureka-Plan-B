"""관심 상품 저장(ARCHIVE) I/O 모듈.

SavedTable(DynamoDB)에 대한 저장/목록/삭제 I/O 를 담당한다. 순수 모듈
`saved_item.py` 의 검증·정규화 결과를 받아 실제 DynamoDB 와 주고받는다.
cache.py / rate_limit.py 와 동일한 boto3 주입 관례를 따른다:

  - 모듈 수준에서 boto3 를 만들지 않는다. `list_saved`/`save_item`/`delete_item`
    은 DynamoDB Table 리소스를 인자로 주입받는다. 테스트는 query/put_item/
    delete_item 만 구현한 가짜 객체를 넘기면 되고 실제 AWS 호출은 없다.
  - 런타임용 `get_saved_table(...)` 헬퍼는 boto3 import 를 함수 내부에서만 한다.

SavedTable 스키마:
  | 속성           | 타입          | 설명                                    |
  |----------------|---------------|-----------------------------------------|
  | clientId (PK)  | String        | 브라우저 단위 UUID v4 구분자            |
  | savedId  (SK)  | String        | 저장 항목 UUID v4                       |
  | title/link/... | 각 타입       | SAVED_FIELDS (검색 결과 값)            |
  | savedAt        | Number(epoch) | 저장 시각                              |
  | ttl            | Number(epoch) | savedAt + 90일 — DynamoDB TTL          |
"""

from typing import Any, Optional, Protocol

from .saved_item import (
    SAVED_MAX_PER_CLIENT,
    SavedItemError,
    build_saved_item,
    to_public_item,
)

__all__ = [
    "SavedTable",
    "list_saved",
    "save_item",
    "delete_item",
    "get_saved_table",
]


class SavedTable(Protocol):
    """주입받는 DynamoDB Table 의 최소 인터페이스."""

    def query(self, **kwargs: Any) -> dict[str, Any]: ...

    def put_item(self, **kwargs: Any) -> dict[str, Any]: ...

    def delete_item(self, **kwargs: Any) -> dict[str, Any]: ...


def _query_all(table: SavedTable, client_id: str) -> list[dict[str, Any]]:
    """clientId 파티션의 모든 저장 항목을 조회한다(페이지네이션 포함)."""
    from boto3.dynamodb.conditions import Key  # 지연 import(테스트는 가짜 주입)

    items: list[dict[str, Any]] = []
    kwargs: dict[str, Any] = {"KeyConditionExpression": Key("clientId").eq(client_id)}
    while True:
        response = table.query(**kwargs)
        items.extend(response.get("Items", []))
        last_key = response.get("LastEvaluatedKey")
        if not last_key:
            break
        kwargs["ExclusiveStartKey"] = last_key
    return items


def list_saved(table: SavedTable, client_id: str) -> list[dict[str, Any]]:
    """clientId 의 저장 목록을 최신순(savedAt 내림차순)으로 공개 dict 로 반환한다."""
    items = _query_all(table, client_id)
    items.sort(key=lambda it: int(it.get("savedAt", 0)), reverse=True)
    return [to_public_item(it) for it in items]


def save_item(
    table: SavedTable,
    client_id: str,
    normalized: dict[str, Any],
    *,
    saved_id: Optional[str] = None,
    saved_at: Optional[int] = None,
) -> dict[str, Any]:
    """정규화된 상품을 저장한다. 중복 link 는 기존 항목을 유지하고, 한도를 넘으면 거부.

    규칙:
      - 같은 link 가 이미 있으면 새로 만들지 않고 **기존 항목(공개 dict)** 을 반환한다
        (중복 저장 금지). put_item 을 호출하지 않는다.
      - 저장 개수가 SAVED_MAX_PER_CLIENT(50) 이상이면 SAVED_LIMIT 오류를 던진다
        (단, 중복이면 개수가 늘지 않으므로 먼저 중복 검사).
      - 그 외에는 build_saved_item 으로 항목을 만들어 put_item 하고 공개 dict 반환.
    """
    existing = _query_all(table, client_id)

    # 1) 중복 link: 기존 항목 유지(새로 만들지 않음).
    target_link = normalized.get("link")
    for it in existing:
        if it.get("link") == target_link:
            return to_public_item(it)

    # 2) 한도 검사(중복이 아닐 때만 개수가 는다).
    if len(existing) >= SAVED_MAX_PER_CLIENT:
        raise SavedItemError(
            "SAVED_LIMIT",
            400,
            f"관심 상품은 최대 {SAVED_MAX_PER_CLIENT}개까지 저장할 수 있습니다. "
            "기존 항목을 삭제한 뒤 다시 시도하세요.",
        )

    item = build_saved_item(
        client_id, normalized, saved_id=saved_id, saved_at=saved_at
    )
    table.put_item(Item=item)
    return to_public_item(item)


def delete_item(table: SavedTable, client_id: str, saved_id: str) -> None:
    """clientId + savedId 로 저장 항목을 삭제한다(해당 소유자 파티션 내에서만)."""
    table.delete_item(Key={"clientId": client_id, "savedId": saved_id})


def get_saved_table(table_name: str, *, region_name: Optional[str] = None) -> Any:
    """런타임(handler)에서 SavedTable DynamoDB Table 리소스를 얻는 헬퍼.

    boto3 import 를 함수 내부에서만 수행하므로, boto3 가 없거나 모킹된 테스트
    환경에서도 모듈 import 가 실패하지 않는다.
    """
    import boto3  # 지연 import

    resource = boto3.resource("dynamodb", region_name=region_name)
    return resource.Table(table_name)
