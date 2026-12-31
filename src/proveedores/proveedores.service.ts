import { Injectable, NotFoundException, InternalServerErrorException, ForbiddenException } from '@nestjs/common';
import { CreateProveedoreDto } from './dto/create-proveedor.dto';
import { UpdateProveedoreDto } from './dto/update-proveedor.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Proveedor } from './entities/proveedor.entity';
import { Equal, Repository } from 'typeorm';

@Injectable()
export class ProveedoresService {
  constructor(@InjectRepository(Proveedor) private readonly proveedorRepository: Repository<Proveedor>) {
    console.log('Servicios de proveedores inicializados');
  }

  async create(createProveedoreDto: CreateProveedoreDto, empresaId: string | null) {
    try {
      if (!empresaId) {
        throw new ForbiddenException('El usuario no pertenece a ninguna empresa');
      }
      // The tenant always comes from the JWT; any body id_empresa is discarded.
      const { id_empresa, ...rest } = createProveedoreDto as CreateProveedoreDto & { id_empresa?: unknown };
      const nuevoProveedor = this.proveedorRepository.create({
        ...rest,
        id_empresa: { id_empresa: empresaId },
      });
      return await this.proveedorRepository.save(nuevoProveedor);
    } catch (error) {
      console.error('Error al crear el proveedor:', error);
      if (error instanceof ForbiddenException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al crear el proveedor');
    }
  }

  findAll(empresaId: string | null) {
    return this.proveedorRepository.find({
      where: { id_empresa: Equal(empresaId) },
      relations: ['id_empresa'],
    });
  }

  async findOne(id: string, empresaId: string | null) {
    try {
      // Equal() keeps the tenant filter even when empresaId is null (no rows -> 404).
      const proveedor = await this.proveedorRepository.findOne({
        where: { id_proveedor: id, id_empresa: Equal(empresaId) },
        relations: ['id_empresa'],
      });
      if (!proveedor) {
        throw new NotFoundException('Proveedor no encontrado');
      }
      return proveedor;
    } catch (error) {
      console.error('Error al buscar el proveedor:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al buscar el proveedor');
    }
  }

  async update(id: string, updateProveedoreDto: UpdateProveedoreDto, empresaId: string | null) {
    try {
      const proveedor = await this.proveedorRepository.findOne({
        where: { id_proveedor: id, id_empresa: Equal(empresaId) },
      });
      if (!proveedor) {
        throw new NotFoundException('Proveedor no encontrado');
      }
      // The tenant always comes from the JWT; any body id_empresa is discarded.
      const { id_empresa, ...rest } = updateProveedoreDto as UpdateProveedoreDto & { id_empresa?: unknown };
      this.proveedorRepository.merge(proveedor, rest);
      return await this.proveedorRepository.save(proveedor);
    } catch (error) {
      console.error('Error al actualizar el proveedor:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al actualizar el proveedor');
    }
  }

  async remove(id: string, empresaId: string | null) {
    try {
      const proveedor = await this.proveedorRepository.findOne({
        where: { id_proveedor: id, id_empresa: Equal(empresaId) },
      });
      if (!proveedor) {
        throw new NotFoundException('Proveedor no encontrado');
      }
      return await this.proveedorRepository.remove(proveedor);
    } catch (error) {
      console.error('Error al eliminar el proveedor:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al eliminar el proveedor');
    }
  }
}
