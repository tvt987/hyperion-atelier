FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY AegisZeroTrustIam.sln ./
COPY AegisIam.Api/AegisIam.Api.csproj AegisIam.Api/
COPY AegisIam.Tests/AegisIam.Tests.csproj AegisIam.Tests/
RUN dotnet restore AegisZeroTrustIam.sln

COPY . .
RUN dotnet publish AegisIam.Api/AegisIam.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
ENV ASPNETCORE_URLS=http://+:5080
EXPOSE 5080

COPY --from=build /app/publish ./
ENTRYPOINT ["dotnet", "AegisIam.Api.dll"]
