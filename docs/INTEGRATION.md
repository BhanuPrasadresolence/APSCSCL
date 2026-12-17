# Replacing seed data with real APIs

The screens never read seed files. They call hooks, which call domain services, which call the interfaces in
`src/services/data/providers/interfaces.ts`. Connecting real data means filling in the API side of those
interfaces. No page needs to change.

PostgreSQL is reached through a back-end API that you provide. The browser must never hold database
credentials.

## Steps

1. **Agree the contract.** For each resource, the endpoint path, parameters, response shape and authentication.
2. **Set the environment** in `.env`:
   ```
   VITE_DATA_SOURCE=api
   VITE_API_BASE_URL=<your API base URL>
   ```
3. **Fill the paths** in `src/config/apiEndpoints.ts`. They are intentionally empty today.
4. **Map the fields** in `src/services/data/adapters/index.ts`, and call those mappers from
   `src/services/data/api/apiProvider.ts`. Today the provider passes responses through unchanged, which only
   works if your API already returns the shapes in `src/types/domain.ts`.
5. **Register provenance.** Your provenance endpoint should include an entry with id `live-api`
   (kind `LIVE`), plus `MASTER` entries for verified registers.
6. **Authentication.** `src/services/api/httpClient.ts` sends cookies (`credentials: 'include'`).
   Change it there if you use bearer tokens.
7. **Verify** screen by screen. A missing endpoint shows an error on the screens that need it.
   **Seed data is never used as a fallback.**

## Resources

| Endpoint key | Type returned | Likely source table |
|---|---|---|
| `districts`, `mandals` | `District[]`, `Mandal[]` | masters |
| `periods` | `{ periods, cycles }` | reporting calendar |
| `provenance` | `Provenance[]` | data catalogue |
| `godowns`, `godownById` | `Godown[]`, `Godown` | godown register |
| `compartments` | `Compartment[]` | compartment register (tenure, rent, renewal) |
| `stockPositions` | `StockPosition[]` | stock system |
| `rents`, `htRates` | `RentRecord[]`, `HtRate[]` | rent roll, H&T master |
| `rateCard` | `RateCard` | policy parameters |
| `godownConditions`, `railSidings` | `GodownCondition[]`, `RailSiding[]` | engineering, rail data |
| `districtMetrics`, `districtSnapshots` | `DistrictMetrics[]`, `DistrictSnapshot[]` | allocation, mills, FPS |
| `seasonalBalance` | `SeasonalBalance[]` | monthly procurement and consumption |
| `questionnaire`, `assessments`, `saveAssessmentStage` | assessment types | inspection system |
| `transfers`, `updateTransfer`, `movementPlans`, `saveMovementPlan` | transfer types | movement workflow |
| `intraDistrict` | `IntraDistrictData` | RSK, mill, MLS and FPS systems |
| `notifications`, `reportHistory` | as typed | platform services |

`reportHistory` is used for both reading (GET) and adding (POST). Marking a notification read is a no-op in
the API provider until you give it an endpoint.

## Volume

Domain services currently load full lists and filter and paginate in the browser. That suits a few thousand
godown-level records. For larger data (lots, trips), add paged methods to the provider interface and move
aggregation to the server.

## AI assistant

Implement `AssistantService` (`src/services/assistant/assistantService.ts`) against your service and return it
from `getAssistant()`. Return `provenance.kind: 'LIVE'` only for answers actually built from live data. Keep
model keys on the server. Setting `VITE_ASSISTANT_API_URL` today shows a "not implemented" error.

## Another data source

`setProviders()` in `src/services/data/index.ts` accepts any implementation of `DataProviders`, for example a
mock for testing or a mix of live and unavailable resources. If you mix sources, give each record its correct
provenance id so users can tell them apart.
