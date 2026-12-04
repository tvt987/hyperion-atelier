FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY LedgerSepa.sln ./
COPY src/LedgerSepa.Api/LedgerSepa.Api.csproj src/LedgerSepa.Api/
COPY tests/LedgerSepa.Tests/LedgerSepa.Tests.csproj tests/LedgerSepa.Tests/
RUN dotnet restore LedgerSepa.sln

COPY src/ src/
RUN dotnet publish src/LedgerSepa.Api/LedgerSepa.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://+:5056
EXPOSE 5056

COPY --from=build /app/publish .
USER app

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -fsS http://localhost:5056/api/v1/health || exit 1

ENTRYPOINT ["dotnet", "LedgerSepa.Api.dll"]
