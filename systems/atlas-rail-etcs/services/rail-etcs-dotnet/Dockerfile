FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY AtlasRail.sln ./
COPY src/AtlasRail.Api/AtlasRail.Api.csproj src/AtlasRail.Api/
RUN dotnet restore src/AtlasRail.Api/AtlasRail.Api.csproj

COPY src/ src/
RUN dotnet publish src/AtlasRail.Api/AtlasRail.Api.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080

COPY --from=build /app/publish ./
ENTRYPOINT ["dotnet", "AtlasRail.Api.dll"]
