# Dockerfile
FROM node:20.6.0-alpine

# Set the working directory
WORKDIR /app

# Copy package.json and package-lock.json to the working directory
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy the entire project to the working directory
COPY . .

# Generate the Prisma client
RUN npm run prisma:generate

# Build the application for production
RUN npm run build

WORKDIR /app/dist

# Set the environment variable to run the application in production mode
ENV NODE_ENV production
ENV PORT 4000

# Expose the port that the application will run on
EXPOSE 4000

# Start the application
CMD ["npm", "run", "start:migrate:prod"]